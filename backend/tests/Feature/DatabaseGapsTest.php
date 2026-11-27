<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Coupon;
use App\Models\Plan;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DatabaseGapsTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    private User $admin;

    private Plan $plan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        $this->seed(PlanSeeder::class);
        $this->student = User::factory()->create();
        $this->admin = User::factory()->superAdmin()->create();
        $this->plan = Plan::query()->where('class_id', SchoolClass::query()->where('level', 12)->value('id'))->firstOrFail();
        $this->plan->update(['price' => 1000]);
    }

    public function test_admin_changes_are_audited_without_secrets(): void
    {
        $this->actingAs($this->admin)->putJson("/api/v1/admin/plans/{$this->plan->id}", [
            'category' => 'class', 'classId' => (string) $this->plan->class_id, 'name' => 'Class 12 Pro', 'price' => 1200,
            'testCount' => 100, 'features' => [], 'durationDays' => null, 'isActive' => true, 'password' => 'should-not-be-stored',
        ])->assertOk();
        $this->getJson('/api/v1/admin/plans')->assertOk(); // reads are not audited

        $log = AuditLog::query()->sole();
        $this->assertSame('plans.update', $log->action);
        $this->assertSame((string) $this->plan->id, $log->entity_id);
        $this->assertSame($this->admin->id, $log->user_id);
        $this->assertSame(1200, $log->changes['price']);
        $this->assertArrayNotHasKey('password', $log->changes);

        $this->getJson('/api/v1/admin/audit-logs?entityType=plans')->assertOk()->assertJsonPath('data.0.action', 'plans.update');
        $this->actingAs($this->student)->getJson('/api/v1/admin/audit-logs')->assertForbidden();
    }

    public function test_coupon_lowers_the_price_once_per_student(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/admin/coupons', ['code' => 'neet20', 'type' => 'percent', 'value' => 20])
            ->assertCreated()->assertJsonPath('data.code', 'NEET20');

        $this->actingAs($this->student)->postJson('/api/v1/subscription/coupon', ['planId' => $this->plan->id, 'code' => 'neet20'])
            ->assertOk()->assertJsonPath('data.discount', 200)->assertJsonPath('data.finalPrice', 800);
        $this->postJson('/api/v1/subscription/coupon', ['planId' => $this->plan->id, 'code' => 'NOPE'])->assertStatus(422)->assertJsonPath('code', 'coupon_invalid');

        $this->postJson('/api/v1/subscription/requests', ['planId' => $this->plan->id, 'coupon' => 'NEET20'])->assertCreated();
        $sub = Subscription::query()->where('user_id', $this->student->id)->sole();
        $this->assertSame(800, $sub->amount);
        $this->assertSame(1000, $sub->list_price);
        $this->assertSame('NEET20', $sub->coupon_code);

        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$sub->id}/approve")->assertOk();
        $this->assertSame(1, Coupon::query()->sole()->used_count);

        // Used once: the same student can't use it again.
        $this->actingAs($this->student)->postJson('/api/v1/subscription/coupon', ['planId' => $this->plan->id, 'code' => 'NEET20'])
            ->assertStatus(422)->assertJsonPath('errors.coupon.0', 'You have already used this coupon.');
    }

    public function test_a_100_percent_coupon_activates_the_package_without_payment(): void
    {
        Coupon::query()->create(['code' => 'FREE100', 'type' => 'percent', 'value' => 100]);

        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $this->plan->id, 'coupon' => 'FREE100'])
            ->assertCreated()->assertJsonPath('data.active.0.planName', $this->plan->name)->assertJsonPath('data.active.0.amount', 0);
    }

    public function test_refund_closes_the_package_and_leaves_revenue(): void
    {
        $sub = Subscription::query()->create(['user_id' => $this->student->id, 'plan_id' => $this->plan->id, 'class_id' => $this->plan->class_id, 'plan_name' => 'Class 12', 'amount' => 1000, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subDay()]);

        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$sub->id}/refund", ['amount' => 600, 'note' => 'Asked within 7 days'])
            ->assertOk()->assertJsonPath('data.status', 'refunded')->assertJsonPath('data.refundAmount', 600);

        $this->getJson('/api/v1/admin/revenue')->assertJsonPath('data.totals.allTime', 0)->assertJsonPath('data.totals.refunded', 600);
        $this->actingAs($this->student)->getJson('/api/v1/subscription')->assertJsonCount(0, 'data.active');
    }

    public function test_a_razorpay_refund_webhook_closes_the_package(): void
    {
        config(['services.razorpay.webhook_secret' => 'whsec']);
        $sub = Subscription::query()->create(['user_id' => $this->student->id, 'plan_id' => $this->plan->id, 'class_id' => $this->plan->class_id, 'plan_name' => 'Class 12', 'amount' => 1000, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subDay()]);
        $sub->forceFill(['payment_id' => 'pay_77', 'paid_at' => now()])->save();

        $payload = json_encode(['event' => 'refund.processed', 'payload' => ['refund' => ['entity' => ['id' => 'rfnd_1', 'payment_id' => 'pay_77', 'amount' => 100000]]]]);
        $this->call('POST', '/api/v1/payments/razorpay/webhook', [], [], [], ['HTTP_X_RAZORPAY_SIGNATURE' => hash_hmac('sha256', $payload, 'whsec'), 'CONTENT_TYPE' => 'application/json'], $payload)->assertOk();

        $sub->refresh();
        $this->assertSame(Subscription::REFUNDED, $sub->status);
        $this->assertSame('rfnd_1', $sub->refund_id);
        $this->assertSame(1000, $sub->refund_amount);
    }

    public function test_students_get_in_app_messages_and_can_mark_them_read(): void
    {
        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $this->plan->id])->assertCreated();
        $sub = Subscription::query()->sole();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$sub->id}/approve")->assertOk();

        $this->actingAs($this->student)->getJson('/api/v1/notifications')->assertOk()
            ->assertJsonPath('data.unread', 1)
            ->assertJsonPath('data.items.0.kind', 'package')
            ->assertJsonPath('data.items.0.link', '/test/start');
        $this->postJson('/api/v1/notifications/read')->assertOk()->assertJsonPath('data.unread', 0);
    }

    public function test_questions_take_a_source_but_previous_year_questions_are_gone(): void
    {
        $sub = Subtopic::query()->with('topic.subject')->whereHas('topic.subject', fn ($q) => $q->whereNotNull('class_id'))->firstOrFail();
        $base = [
            'category' => 'class', 'classId' => $sub->topic->subject->class_id, 'subjectId' => $sub->topic->subject_id, 'topicId' => $sub->topic_id, 'subtopicId' => $sub->id,
            'difficulty' => 'easy', 'text' => 'What is the value of 2 + 2 in base ten?', 'options' => ['A' => '3', 'B' => '4', 'C' => '5', 'D' => '6'],
            'correctOption' => 'B', 'explanation' => '2 + 2 = 4', 'marks' => 4, 'status' => 'active',
        ];

        $this->actingAs($this->admin)->postJson('/api/v1/admin/questions', $base + ['source' => 'pyq'])->assertStatus(422)->assertJsonValidationErrors('source');
        $this->postJson('/api/v1/admin/questions', $base + ['source' => 'ncert'])->assertCreated()
            ->assertJsonPath('data.source', 'ncert')->assertJsonMissingPath('data.year');
        $this->getJson('/api/v1/admin/questions?source=ncert')->assertOk()->assertJsonPath('meta.total', 1);
    }
}
