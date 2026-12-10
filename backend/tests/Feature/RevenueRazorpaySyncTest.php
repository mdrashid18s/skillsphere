<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\PaymentSyncLog;
use App\Models\Plan;
use App\Models\RazorpayWebhookEvent;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * End-to-end verification of Revenue Management, Payment Tracking, Webhooks, Cron & Manual Razorpay Sync.
 */
class RevenueRazorpaySyncTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $student;

    private Plan $plan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([CatalogSeeder::class, PlanSeeder::class]);
        $this->admin = User::factory()->superAdmin()->create();
        $this->student = User::factory()->create(['name' => 'Karan Mehta', 'mobile' => '9876500112']);
        $this->plan = Plan::query()->where('class_id', SchoolClass::query()->where('level', 12)->value('id'))->orderBy('price')->firstOrFail();

        config([
            'services.razorpay.key_id' => 'rzp_test_key',
            'services.razorpay.key_secret' => 'rzp_test_secret',
            'services.razorpay.webhook_secret' => 'whsec_test_secret',
        ]);
    }

    public function test_pending_and_failed_excluded_from_revenue_and_webhook_activates_idempotently(): void
    {
        $fakeOrderId = 'order_REV_1';
        Http::fake(['https://api.razorpay.com/v1/orders' => function () use (&$fakeOrderId) {
            return Http::response(['id' => $fakeOrderId], 200);
        }]);

        // 1. Student checks out -> creates pending Payment (in paise) & pending Subscription
        $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planIds' => [$this->plan->id]])
            ->assertCreated()
            ->assertJsonPath('data.orderId', 'order_REV_1')
            ->assertJsonPath('data.amount', $this->plan->price * 100);

        $payment = Payment::query()->where('razorpay_order_id', 'order_REV_1')->firstOrFail();
        $this->assertSame(Payment::STATUS_PENDING, $payment->status);
        $this->assertSame($this->plan->price * 100, $payment->amount_paise);

        // 2. Pending payment MUST NOT count in collected revenue
        $rev = $this->actingAs($this->admin)->getJson('/api/v1/admin/revenue')->assertOk()->json('data');
        $this->assertSame(0, $rev['cards']['todayRevenue']['paise']);
        $this->assertSame(0, $rev['cards']['totalRevenue']['paise']);
        $this->assertSame($this->plan->price * 100, $rev['cards']['pendingPayments']['paise']);
        $this->assertSame(1, $rev['cards']['pendingPayments']['count']);

        // 3. Invalid webhook signature is rejected 400 and logged
        $badPayload = json_encode(['event' => 'payment.captured', 'payload' => ['payment' => ['entity' => ['id' => 'pay_X', 'order_id' => 'order_REV_1']]]]);
        $this->call('POST', '/api/v1/payments/razorpay/webhook', [], [], [], [
            'HTTP_X_RAZORPAY_SIGNATURE' => 'wrong_sig',
            'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_bad_1',
            'CONTENT_TYPE' => 'application/json',
        ], $badPayload)->assertStatus(400);
        $this->assertSame(1, RazorpayWebhookEvent::query()->where('signature_valid', false)->count());

        // 4. Valid Razorpay webhook payment.captured updates payment & activates subscription once
        $goodPayload = json_encode([
            'event' => 'payment.captured',
            'payload' => ['payment' => ['entity' => ['id' => 'pay_LIVE_1', 'order_id' => 'order_REV_1', 'method' => 'upi']]],
        ]);
        $sig = hash_hmac('sha256', $goodPayload, 'whsec_test_secret');
        $this->call('POST', '/api/v1/payments/razorpay/webhook', [], [], [], [
            'HTTP_X_RAZORPAY_SIGNATURE' => $sig,
            'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_cap_1',
            'CONTENT_TYPE' => 'application/json',
        ], $goodPayload)->assertOk();

        // Duplicate delivery of the exact same webhook event ID does not duplicate subscriptions/events
        $this->call('POST', '/api/v1/payments/razorpay/webhook', [], [], [], [
            'HTTP_X_RAZORPAY_SIGNATURE' => $sig,
            'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_cap_1',
            'CONTENT_TYPE' => 'application/json',
        ], $goodPayload)->assertOk();

        $payment->refresh();
        $this->assertSame(Payment::STATUS_SUCCESS, $payment->status);
        $this->assertSame('pay_LIVE_1', $payment->razorpay_payment_id);
        $this->assertSame('upi', $payment->payment_method);
        $this->assertSame(1, RazorpayWebhookEvent::query()->where('event_id', 'evt_cap_1')->count());
        $this->assertSame(Subscription::ACTIVE, Subscription::query()->where('payment_record_id', $payment->id)->value('status'));

        // 5. Revenue cards + Analytics endpoint match strictly in paise
        $revAfter = $this->actingAs($this->admin)->getJson('/api/v1/admin/revenue')->assertOk()->json('data');
        $this->assertSame($this->plan->price * 100, $revAfter['cards']['todayRevenue']['paise']);
        $this->assertSame($this->plan->price * 100, $revAfter['cards']['totalRevenue']['paise']);
        $this->assertSame(0, $revAfter['cards']['pendingPayments']['count']);
        $this->assertSame(1, $revAfter['cards']['totalSales']['count']);

        $analytics = $this->actingAs($this->admin)->getJson('/api/v1/admin/revenue/analytics?preset=this_month&granularity=daily')
            ->assertOk()->json('data');
        $this->assertSame($this->plan->price * 100, $analytics['periodTotals']['revenuePaise']);
        $this->assertSame(1, $analytics['periodTotals']['transactions']);

        // 6. Transaction detail & timeline page returns events, webhooks & subscription
        $detail = $this->actingAs($this->admin)->getJson("/api/v1/admin/revenue/payments/{$payment->id}")
            ->assertOk()->json('data');
        $this->assertSame('Karan Mehta', $detail['payment']['student']['name']);
        $this->assertSame('pay_LIVE_1', $detail['payment']['razorpayPaymentId']);
        $this->assertGreaterThanOrEqual(2, count($detail['events']));
        $this->assertCount(1, array_filter($detail['webhooks'], fn ($w) => $w['signatureValid'] && $w['status'] === 'processed'));

        // 7. Payment failure webhook marks another order failed without touching revenue
        $fakeOrderId = 'order_FAIL_1';
        $student2 = User::factory()->create();
        $this->actingAs($student2)->postJson('/api/v1/subscription/checkout', ['planIds' => [$this->plan->id]])->assertCreated();

        $failPayload = json_encode([
            'event' => 'payment.failed',
            'payload' => ['payment' => ['entity' => ['id' => 'pay_FAIL_1', 'order_id' => 'order_FAIL_1', 'error_description' => 'Insufficient funds']]],
        ]);
        $this->call('POST', '/api/v1/payments/razorpay/webhook', [], [], [], [
            'HTTP_X_RAZORPAY_SIGNATURE' => hash_hmac('sha256', $failPayload, 'whsec_test_secret'),
            'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_fail_1',
            'CONTENT_TYPE' => 'application/json',
        ], $failPayload)->assertOk();

        $revFinal = $this->actingAs($this->admin)->getJson('/api/v1/admin/revenue')->assertOk()->json('data');
        $this->assertSame($this->plan->price * 100, $revFinal['cards']['totalRevenue']['paise']);
        $this->assertSame(1, $revFinal['cards']['failedPayments']['count']);
        $this->assertSame($this->plan->price * 100, $revFinal['cards']['failedPayments']['paise']);
    }

    public function test_cron_and_manual_razorpay_sync_reconcile_only_pending_and_handle_errors(): void
    {
        $subDone = Subscription::query()->create([
            'user_id' => $this->student->id,
            'plan_id' => $this->plan->id,
            'class_id' => $this->plan->class_id,
            'plan_name' => $this->plan->name,
            'amount' => $this->plan->price,
            'status' => Subscription::ACTIVE,
            'starts_at' => now()->subDay(),
            'payment_provider' => 'razorpay',
            'payment_order_id' => 'order_FINALIZED',
            'payment_id' => 'pay_FINALIZED',
            'paid_at' => now()->subDay(),
        ]);
        Payment::query()->create([
            'user_id' => $this->student->id,
            'plan_id' => $this->plan->id,
            'subscription_id' => $subDone->id,
            'plan_name' => $this->plan->name,
            'provider' => 'razorpay',
            'plan_price_paise' => $this->plan->price * 100,
            'amount_paise' => $this->plan->price * 100,
            'status' => Payment::STATUS_SUCCESS,
            'razorpay_order_id' => 'order_FINALIZED',
            'razorpay_payment_id' => 'pay_FINALIZED',
            'paid_at' => now()->subDay(),
        ]);

        // Two pending online orders
        $studentB = User::factory()->create();
        $subPend1 = Subscription::query()->create([
            'user_id' => $studentB->id,
            'plan_id' => $this->plan->id,
            'class_id' => $this->plan->class_id,
            'plan_name' => $this->plan->name,
            'amount' => $this->plan->price,
            'status' => Subscription::PENDING,
            'payment_provider' => 'razorpay',
            'payment_order_id' => 'order_SYNC_OK',
        ]);
        $p1 = Payment::query()->create([
            'user_id' => $studentB->id,
            'plan_id' => $this->plan->id,
            'subscription_id' => $subPend1->id,
            'plan_name' => $this->plan->name,
            'provider' => 'razorpay',
            'plan_price_paise' => $this->plan->price * 100,
            'amount_paise' => $this->plan->price * 100,
            'status' => Payment::STATUS_PENDING,
            'razorpay_order_id' => 'order_SYNC_OK',
        ]);
        $subPend1->update(['payment_record_id' => $p1->id]);

        $subPend2 = Subscription::query()->create([
            'user_id' => $studentB->id,
            'plan_id' => $this->plan->id,
            'class_id' => $this->plan->class_id,
            'plan_name' => $this->plan->name,
            'amount' => $this->plan->price,
            'status' => Subscription::PENDING,
            'payment_provider' => 'razorpay',
            'payment_order_id' => 'order_SYNC_ERR',
        ]);
        $p2 = Payment::query()->create([
            'user_id' => $studentB->id,
            'plan_id' => $this->plan->id,
            'subscription_id' => $subPend2->id,
            'plan_name' => $this->plan->name,
            'provider' => 'razorpay',
            'plan_price_paise' => $this->plan->price * 100,
            'amount_paise' => $this->plan->price * 100,
            'status' => Payment::STATUS_PENDING,
            'razorpay_order_id' => 'order_SYNC_ERR',
        ]);
        $subPend2->update(['payment_record_id' => $p2->id]);

        $calledOrders = [];
        Http::fake(function ($request) use (&$calledOrders) {
            if (str_contains($request->url(), 'order_SYNC_OK')) {
                $calledOrders[] = 'order_SYNC_OK';

                return Http::response(['items' => [['id' => 'pay_SYNCED_1', 'status' => 'captured', 'method' => 'card']]], 200);
            }
            if (str_contains($request->url(), 'order_SYNC_ERR')) {
                $calledOrders[] = 'order_SYNC_ERR';

                return Http::response(['error' => ['description' => 'Gateway timeout']], 502);
            }
            $calledOrders[] = $request->url();

            return Http::response([], 500);
        });

        // 1. Manual Refresh Button via Admin API
        $res = $this->actingAs($this->admin)->postJson('/api/v1/admin/revenue/sync')
            ->assertOk()->json('data');

        $this->assertSame(2, $res['checked']);
        $this->assertSame(1, $res['updated']);
        $this->assertSame(1, $res['failedToSync']);
        // Finalized order was NEVER unnecessarily requested from Razorpay!
        $this->assertSame(['order_SYNC_OK', 'order_SYNC_ERR'], $calledOrders);
        $this->assertSame(Payment::STATUS_SUCCESS, $p1->fresh()->status);
        $this->assertSame(Subscription::ACTIVE, $subPend1->fresh()->status);
        $this->assertSame(Payment::STATUS_PENDING, $p2->fresh()->status);
        $this->assertSame(1, PaymentSyncLog::query()->count());

        // 2. Concurrent sync lock protection (409)
        $lock = Cache::lock('razorpay:pending_sync', 30);
        $this->assertTrue($lock->get());
        try {
            $this->actingAs($this->admin)->postJson('/api/v1/admin/revenue/sync')
                ->assertStatus(409)->assertJsonPath('code', 'sync_in_progress');
        } finally {
            $lock->release();
        }

        // 3. Cron Artisan command runs cleanly and leaves no errors
        Http::fake(['api.razorpay.com/*' => Http::response(['items' => []], 200)]);
        $this->assertSame(0, Artisan::call('payments:sync-razorpay'));
        $this->assertSame(2, PaymentSyncLog::query()->count());
    }

    public function test_filters_sorting_and_csv_excel_exports(): void
    {
        $sub = Subscription::query()->create([
            'user_id' => $this->student->id,
            'plan_id' => $this->plan->id,
            'class_id' => $this->plan->class_id,
            'plan_name' => $this->plan->name,
            'amount' => $this->plan->price,
            'status' => Subscription::ACTIVE,
            'starts_at' => now(),
            'payment_provider' => 'razorpay',
            'payment_order_id' => 'order_EXP1',
            'payment_id' => 'pay_EXP1',
            'paid_at' => now(),
        ]);

        // Filter by Razorpay Payment ID
        $list = $this->actingAs($this->admin)->getJson('/api/v1/admin/revenue/payments?search=pay_EXP1&status=success')
            ->assertOk()->json('data');
        $this->assertCount(1, $list['data']);
        $this->assertSame('Karan Mehta', $list['data'][0]['student']['name']);
        $this->assertSame($this->plan->price * 100, $list['data'][0]['paymentAmountPaise']);

        // Export CSV & Excel
        $csv = $this->actingAs($this->admin)->get('/api/v1/admin/revenue/export?report=transactions&format=csv&status=success')
            ->assertOk()->streamedContent();
        $this->assertStringContainsString('pay_EXP1', $csv);
        $this->assertStringContainsString('Karan Mehta', $csv);

        $xls = $this->actingAs($this->admin)->get('/api/v1/admin/revenue/export?report=monthly&format=excel')
            ->assertOk()->streamedContent();
        $this->assertStringContainsString('<table border="1">', $xls);
    }
}
