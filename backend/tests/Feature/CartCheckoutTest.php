<?php

namespace Tests\Feature;

use App\Models\Coupon;
use App\Models\Plan;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CartCheckoutTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        $this->seed(PlanSeeder::class);
        $this->student = User::factory()->create();
        config(['services.razorpay.key_id' => 'rzp_test_key', 'services.razorpay.key_secret' => 'shh-secret']);
    }

    private function classPlan(int $level): Plan
    {
        return Plan::query()->where('class_id', SchoolClass::query()->where('level', $level)->value('id'))->orderBy('price')->firstOrFail();
    }

    private function examPlan(): Plan
    {
        return Plan::query()->whereNotNull('entrance_exam_id')->orderBy('price')->firstOrFail();
    }

    public function test_the_cart_is_priced_with_the_coupon_on_the_package_it_helps_most(): void
    {
        $class = $this->classPlan(12);
        $exam = $this->examPlan();
        Coupon::query()->create(['code' => 'SAVE10', 'type' => Coupon::PERCENT, 'value' => 10, 'is_active' => true, 'max_uses_per_student' => 1]);
        $bigger = max($class->price, $exam->price);

        $data = $this->actingAs($this->student)->postJson('/api/v1/subscription/cart', ['planIds' => [$class->id, $exam->id], 'coupon' => 'save10'])
            ->assertOk()->json('data');

        $this->assertSame($class->price + $exam->price, $data['subtotal']);
        $this->assertSame((int) floor($bigger * 10 / 100), $data['discount']);
        $this->assertSame($data['subtotal'] - $data['discount'], $data['total']);
        $this->assertSame('SAVE10', $data['coupon']['code']);
        $this->assertCount(1, collect($data['items'])->where('discount', '>', 0));
    }

    public function test_the_cart_refuses_two_packages_of_one_course_and_unknown_coupons(): void
    {
        $tiers = Plan::query()->where('class_id', SchoolClass::query()->where('level', 12)->value('id'))->orderBy('price')->take(2)->pluck('id')->all();
        $this->assertCount(2, $tiers, 'the seeder has several packages per class');

        $this->actingAs($this->student)->postJson('/api/v1/subscription/cart', ['planIds' => $tiers])
            ->assertStatus(422)->assertJsonPath('code', 'cart_duplicate_course');
        $this->postJson('/api/v1/subscription/cart', ['planIds' => [$tiers[0]], 'coupon' => 'NOPE'])
            ->assertStatus(422)->assertJsonPath('code', 'coupon_invalid');
    }

    public function test_one_payment_activates_every_package_in_the_cart(): void
    {
        Http::fake(['api.razorpay.com/*' => Http::response(['id' => 'order_CART1'], 200)]);
        $class = $this->classPlan(12);
        $exam = $this->examPlan();

        $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planIds' => [$class->id, $exam->id]])
            ->assertCreated()->assertJsonPath('data.orderId', 'order_CART1')->assertJsonPath('data.amount', ($class->price + $exam->price) * 100);
        $this->assertSame(2, Subscription::query()->where('payment_order_id', 'order_CART1')->where('status', Subscription::PENDING)->count());

        $signature = hash_hmac('sha256', 'order_CART1|pay_9', 'shh-secret');
        $active = $this->postJson('/api/v1/subscription/checkout/verify', ['orderId' => 'order_CART1', 'paymentId' => 'pay_9', 'signature' => $signature])
            ->assertOk()->json('data.active');

        $this->assertEqualsCanonicalizing([$class->name, $exam->name], collect($active)->pluck('planName')->all());
    }

    public function test_the_pages_after_paying_come_from_the_env_on_the_site_the_payment_was_started_on(): void
    {
        Http::fake(['api.razorpay.com/*' => Http::response(['id' => 'order_URL1'], 200)]);
        config([
            'cors.allowed_origins' => ['http://localhost:3000', 'http://class.skillsphere.test:3000'],
            'services.razorpay.return_url' => 'http://localhost:3000/thank-you',
            'services.razorpay.cancel_url' => 'http://localhost:3000/cart',
            'services.razorpay.callback_url' => 'http://localhost:8010/api/v1/payments/razorpay/callback',
        ]);

        $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planIds' => [$this->classPlan(12)->id]], ['Origin' => 'http://class.skillsphere.test:3000'])
            ->assertCreated()
            ->assertJsonPath('data.returnUrl', 'http://class.skillsphere.test:3000/thank-you')
            ->assertJsonPath('data.cancelUrl', 'http://class.skillsphere.test:3000/cart')
            ->assertJsonPath('data.callbackUrl', 'http://localhost:8010/api/v1/payments/razorpay/callback');

        // Any other address keeps the pages exactly as set; no callback set = Checkout hands the result to the page.
        config(['services.razorpay.callback_url' => null]);
        $this->postJson('/api/v1/subscription/checkout', ['planIds' => [$this->examPlan()->id]], ['Origin' => 'https://evil.example'])
            ->assertCreated()->assertJsonPath('data.returnUrl', 'http://localhost:3000/thank-you')->assertJsonPath('data.callbackUrl', null);
    }

    public function test_razorpays_redirect_refuses_a_made_up_result_and_sends_a_failure_back_with_the_reason(): void
    {
        config(['services.razorpay.return_url' => 'http://localhost:3000/thank-you', 'services.razorpay.cancel_url' => 'http://localhost:3000/cart']);
        $this->startCheckout('order_CB1');
        $this->app['auth']->forgetGuards();

        // A made-up signature changes nothing.
        $this->post('/api/v1/payments/razorpay/callback', ['razorpay_order_id' => 'order_CB1', 'razorpay_payment_id' => 'pay_CB', 'razorpay_signature' => 'forged'])
            ->assertStatus(303)->assertRedirectContains('http://localhost:3000/cart?payment=failed');
        $this->assertSame(Subscription::PENDING, Subscription::query()->where('payment_order_id', 'order_CB1')->value('status'));

        // A failed payment: Razorpay posts error[…] with the order in its metadata.
        $this->post('/api/v1/payments/razorpay/callback', ['error' => ['description' => 'Bank declined', 'metadata' => json_encode(['order_id' => 'order_CB1', 'payment_id' => 'pay_X'])]])
            ->assertStatus(303)->assertRedirect('http://localhost:3000/cart?payment=failed&reason=Bank+declined&paymentId=pay_X');
        $this->assertSame(Subscription::CANCELLED, Subscription::query()->where('payment_order_id', 'order_CB1')->value('status'));
    }

    public function test_razorpays_redirect_after_paying_lands_on_the_return_page_with_the_receipt(): void
    {
        config(['services.razorpay.return_url' => 'http://localhost:3000/thank-you', 'services.razorpay.cancel_url' => 'http://localhost:3000/cart']);
        $this->startCheckout('order_CB2');
        $this->app['auth']->forgetGuards();
        $location = $this->post('/api/v1/payments/razorpay/callback', [
            'razorpay_order_id' => 'order_CB2', 'razorpay_payment_id' => 'pay_CB', 'razorpay_signature' => hash_hmac('sha256', 'order_CB2|pay_CB', 'shh-secret'),
        ])->assertStatus(303)->headers->get('Location');
        $this->assertStringStartsWith('http://localhost:3000/thank-you?receipt=', $location);
        $this->assertSame(Subscription::ACTIVE, Subscription::query()->where('payment_order_id', 'order_CB2')->value('status'));
    }

    /** Payments Razorpay reports for the open order (changed between requests by the tests). */
    private array $razorpayPayments = [];

    /** Fakes Razorpay (order creation + the order's payments) and starts a checkout for one class package. */
    private function startCheckout(string $orderId): Plan
    {
        Http::fake(fn ($request) => str_ends_with($request->url(), '/payments')
            ? Http::response(['items' => $this->razorpayPayments], 200)
            : Http::response(['id' => $orderId], 200));
        $class = $this->classPlan(12);
        $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planIds' => [$class->id]])->assertCreated();

        return $class;
    }

    public function test_a_failed_or_abandoned_payment_is_not_shown_as_awaiting_approval(): void
    {
        $this->startCheckout('order_F1');
        // While the student is still in Razorpay Checkout the request isn't listed at all.
        $this->getJson('/api/v1/subscription')->assertOk()->assertJsonPath('data.pending', []);

        // The payment failed: the request is closed.
        $this->razorpayPayments = [['id' => 'pay_F', 'status' => 'failed']];
        $this->getJson('/api/v1/subscription')->assertOk()->assertJsonPath('data.pending', []);
        $this->assertSame(Subscription::CANCELLED, Subscription::query()->where('payment_order_id', 'order_F1')->value('status'));
    }

    public function test_an_order_never_paid_is_closed_after_a_couple_of_minutes(): void
    {
        $this->startCheckout('order_A1');
        $this->travel(3)->minutes();

        $this->getJson('/api/v1/subscription')->assertOk()->assertJsonPath('data.pending', []);
        $this->assertSame(Subscription::CANCELLED, Subscription::query()->where('payment_order_id', 'order_A1')->value('status'));
    }

    public function test_a_stuck_payment_is_awaiting_approval_and_a_captured_one_activates(): void
    {
        $class = $this->startCheckout('order_S1');

        // Money held by the bank but not captured: stuck, so it shows as awaiting.
        $this->razorpayPayments = [['id' => 'pay_S', 'status' => 'authorized']];
        $this->getJson('/api/v1/subscription')->assertOk()
            ->assertJsonPath('data.pending.0.planName', $class->name)->assertJsonPath('data.pending.0.awaiting', 'payment');

        // Razorpay captures it later: the package activates on the next visit, even without the browser confirming.
        $this->razorpayPayments = [['id' => 'pay_S', 'status' => 'captured']];
        $this->getJson('/api/v1/subscription')->assertOk()
            ->assertJsonPath('data.pending', [])->assertJsonPath('data.active.0.planName', $class->name);
    }

    public function test_a_paid_cart_has_one_receipt_with_every_package(): void
    {
        Http::fake(['api.razorpay.com/*' => Http::response(['id' => 'order_R1'], 200)]);
        $class = $this->classPlan(12);
        $exam = $this->examPlan();
        $ids = $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planIds' => [$class->id, $exam->id]])->assertCreated()->json('data.subscriptionIds');
        $this->postJson('/api/v1/subscription/checkout/verify', ['orderId' => 'order_R1', 'paymentId' => 'pay_R', 'signature' => hash_hmac('sha256', 'order_R1|pay_R', 'shh-secret')])->assertOk();

        $receipt = $this->getJson("/api/v1/subscription/receipts/{$ids[1]}")->assertOk()->json('data');
        $this->assertSame($ids[0], $receipt['id']);
        $this->assertCount(2, $receipt['items']);
        $this->assertSame($class->price + $exam->price, $receipt['total']);
        $this->assertSame('pay_R', $receipt['paymentId']);
        $this->assertSame('paid', $receipt['status']);
        $this->assertSame($this->student->email, $receipt['customer']['email']);
        $this->assertCount(1, $this->getJson('/api/v1/subscription/receipts')->assertOk()->json('data'));

        // Another student can't open it, and an unpaid request has no receipt.
        $this->actingAs(User::factory()->create())->getJson("/api/v1/subscription/receipts/{$ids[0]}")->assertNotFound();
    }

    public function test_a_cancelled_checkout_closes_its_pending_requests(): void
    {
        Http::fake(['api.razorpay.com/*' => Http::response(['id' => 'order_CART2'], 200)]);
        $class = $this->classPlan(12);

        $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planIds' => [$class->id]])->assertCreated();
        $this->postJson('/api/v1/subscription/checkout/cancel', ['orderId' => 'order_CART2', 'reason' => 'Card declined'])
            ->assertOk()->assertJsonPath('data.pending', []);

        $this->assertSame(Subscription::CANCELLED, Subscription::query()->where('payment_order_id', 'order_CART2')->value('status'));
    }
}
