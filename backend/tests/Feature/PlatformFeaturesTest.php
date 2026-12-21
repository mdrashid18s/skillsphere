<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\EmailVerification;
use App\Models\Note;
use App\Models\Plan;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\StudentAnswer;
use App\Models\Subscription;
use App\Models\TestAttempt;
use App\Models\User;
use App\Notifications\EmailOtpNotification;
use App\Services\Subscriptions\SubscriptionService;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PlatformFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->seed(PlanSeeder::class);
        $this->student = User::factory()->create(['password' => 'secret123']);
        $this->admin = User::factory()->superAdmin()->create();
    }

    /** @return array<string, int|string> */
    private function classSelection(): array
    {
        $sub = $this->subtopicOf('projectile-motion', 12);

        return [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ];
    }

    private function class12Plan(): Plan
    {
        return Plan::query()->where('class_id', SchoolClass::query()->where('level', 12)->value('id'))->firstOrFail();
    }

    /** Starts a test, answers the first question wrongly and submits. Returns the attempt. */
    private function takeTestWithAMistake(): TestAttempt
    {
        $this->withPackages($this->student);
        $id = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated()->json('data.id');
        $attempt = TestAttempt::query()->where('public_id', $id)->firstOrFail();
        $answer = StudentAnswer::query()->where('test_attempt_id', $attempt->id)->where('position', 1)->with('question.options')->firstOrFail();
        $wrong = $answer->question->options->firstWhere('is_correct', false)->label;
        $this->putJson("/api/v1/attempts/{$id}/answers/{$answer->question_id}", ['selected_option' => $answer->displayKeyFor($wrong), 'marked_for_review' => false, 'time_spent' => 30])->assertOk();
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        return $attempt;
    }

    public function test_forgot_password_emails_a_code_that_sets_a_new_password(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/auth/password/forgot', ['email' => strtoupper($this->student->email)])->assertOk();
        Notification::assertSentTo($this->student, EmailOtpNotification::class);
        EmailVerification::query()->where('purpose', 'reset')->latest('id')->firstOrFail()->update(['code_hash' => Hash::make('135790')]);

        $this->postJson('/api/v1/auth/password/reset', ['email' => $this->student->email, 'code' => '000000', 'password' => 'newpass123'])->assertStatus(422);
        $this->postJson('/api/v1/auth/password/reset', ['email' => $this->student->email, 'code' => '135790', 'password' => 'newpass123'])
            ->assertOk()->assertJsonStructure(['data' => ['token']]);

        $this->postJson('/api/v1/auth/signin', ['email' => $this->student->email, 'password' => 'secret123'])->assertStatus(401);
        $this->postJson('/api/v1/auth/signin', ['email' => $this->student->email, 'password' => 'newpass123'])->assertOk();
    }

    public function test_forgot_password_says_when_the_email_has_no_account_or_is_unverified(): void
    {
        Notification::fake();
        $unverified = User::factory()->create(['email_verified_at' => null]);

        $this->postJson('/api/v1/auth/password/forgot', ['email' => 'nobody@example.com'])->assertNotFound()->assertJsonPath('code', 'account_not_found');
        $this->postJson('/api/v1/auth/password/forgot', ['email' => $unverified->email])->assertForbidden()->assertJsonPath('code', 'email_unverified');
        Notification::assertNothingSent();
    }

    public function test_change_password_needs_the_current_password(): void
    {
        $this->actingAs($this->student)->putJson('/api/v1/auth/password', ['currentPassword' => 'wrong999', 'password' => 'another123'])
            ->assertStatus(422)->assertJsonValidationErrors('currentPassword');
        $this->putJson('/api/v1/auth/password', ['currentPassword' => 'secret123', 'password' => 'another123'])->assertNoContent();

        $this->assertTrue(Hash::check('another123', $this->student->fresh()->password));
    }

    public function test_notes_unlock_with_the_package_of_that_class(): void
    {
        Storage::fake('local');
        $classId = SchoolClass::query()->where('level', 12)->value('id');

        $this->actingAs($this->admin)->post('/api/v1/admin/notes', [
            'category' => 'class', 'classId' => $classId, 'title' => 'Kinematics notes',
            'file' => UploadedFile::fake()->create('kinematics.pdf', 200, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertCreated();
        $this->postJson('/api/v1/admin/notes', ['category' => 'class', 'classId' => $classId, 'title' => 'Free formula sheet', 'body' => 'v = u + at', 'isFree' => true])->assertCreated();
        $this->postJson('/api/v1/admin/notes', ['category' => 'class', 'classId' => $classId, 'title' => 'Empty'])->assertStatus(422)->assertJsonValidationErrors('body');

        $paid = Note::query()->where('title', 'Kinematics notes')->firstOrFail();
        $free = Note::query()->where('title', 'Free formula sheet')->firstOrFail();

        $this->actingAs($this->student)->getJson('/api/v1/notes')->assertOk()->assertJsonPath('data.selected.unlocked', false);
        $this->getJson("/api/v1/notes/{$free->id}")->assertOk()->assertJsonPath('data.body', 'v = u + at');
        $this->get("/api/v1/notes/{$paid->id}/file", ['Accept' => 'application/json'])->assertStatus(402);

        Subscription::query()->create(['user_id' => $this->student->id, 'plan_id' => $this->class12Plan()->id, 'class_id' => $classId, 'plan_name' => 'Class 12', 'amount' => 999, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subMinute()]);

        $this->getJson('/api/v1/notes')->assertJsonPath('data.selected.unlocked', true);
        $this->get("/api/v1/notes/{$paid->id}/file")->assertOk()->assertHeader('Content-Type', 'application/pdf');
    }

    public function test_a_course_the_student_already_has_cannot_be_requested_again(): void
    {
        $plan = $this->class12Plan();
        Subscription::query()->create(['user_id' => $this->student->id, 'plan_id' => $plan->id, 'class_id' => $plan->class_id, 'plan_name' => $plan->name, 'amount' => 999, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subMinute()]);

        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $plan->id])->assertStatus(409)->assertJsonPath('code', 'already_subscribed');
        $this->assertSame(0, Subscription::query()->where('status', Subscription::PENDING)->count());
    }

    public function test_an_approved_package_fills_an_empty_profile_course(): void
    {
        $jee = Plan::query()->whereHas('entranceExam', fn ($q) => $q->where('short_name', 'JEE Main'))->firstOrFail();

        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $jee->id])->assertCreated();
        $request = Subscription::query()->where('user_id', $this->student->id)->where('status', Subscription::PENDING)->firstOrFail();
        app(SubscriptionService::class)->approve($request, $this->admin);

        $this->assertSame('JEE Main', $this->student->profile()->value('target_exam'));
    }

    public function test_buying_another_course_keeps_the_course_chosen_in_the_profile(): void
    {
        $this->student->profile()->updateOrCreate([], ['target_exam' => 'CUET']);
        $jee = Plan::query()->whereHas('entranceExam', fn ($q) => $q->where('short_name', 'JEE Main'))->firstOrFail();

        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $jee->id])->assertCreated();
        $request = Subscription::query()->where('user_id', $this->student->id)->where('status', Subscription::PENDING)->firstOrFail();
        app(SubscriptionService::class)->approve($request, $this->admin);

        $this->assertSame('CUET', $this->student->profile()->value('target_exam'));
        $this->assertSame(Subscription::ACTIVE, $request->fresh()->status);
    }

    public function test_online_payment_activates_the_package_after_a_valid_signature(): void
    {
        config(['services.razorpay.key_id' => 'rzp_test_key', 'services.razorpay.key_secret' => 'shh-secret']);
        Http::fake(['api.razorpay.com/*' => Http::response(['id' => 'order_ABC123', 'amount' => 99900], 200)]);
        $plan = $this->class12Plan();

        $this->actingAs($this->student)->getJson('/api/v1/plans')->assertJsonPath('data.onlinePayment', true);
        $this->postJson('/api/v1/subscription/checkout', ['planId' => $plan->id])->assertCreated()
            ->assertJsonPath('data.orderId', 'order_ABC123')->assertJsonPath('data.amount', $plan->price * 100);

        $this->postJson('/api/v1/subscription/checkout/verify', ['orderId' => 'order_ABC123', 'paymentId' => 'pay_1', 'signature' => 'forged'])->assertStatus(422);
        $this->assertSame(Subscription::PENDING, Subscription::query()->where('payment_order_id', 'order_ABC123')->value('status'));

        $signature = hash_hmac('sha256', 'order_ABC123|pay_1', 'shh-secret');
        $this->postJson('/api/v1/subscription/checkout/verify', ['orderId' => 'order_ABC123', 'paymentId' => 'pay_1', 'signature' => $signature])
            ->assertOk()->assertJsonPath('data.active.0.planName', $plan->name)->assertJsonPath('data.active.0.paidOnline', true);
    }

    public function test_checkout_is_refused_while_payments_are_not_configured(): void
    {
        config(['services.razorpay.key_id' => null, 'services.razorpay.key_secret' => null]);

        $this->actingAs($this->student)->postJson('/api/v1/subscription/checkout', ['planId' => $this->class12Plan()->id])->assertStatus(503);
    }

    public function test_mistakes_leaderboard_and_question_report(): void
    {
        $attempt = $this->takeTestWithAMistake();

        $mistakes = $this->actingAs($this->student)->getJson('/api/v1/mistakes')->assertOk()->json('data');
        $this->assertNotEmpty($mistakes['items']);
        $first = $mistakes['items'][0];
        $this->assertNotSame($first['selected'], $first['correctOption']);

        $this->getJson('/api/v1/leaderboard')->assertOk()
            ->assertJsonPath('data.selected.name', 'Class 12')
            ->assertJsonPath('data.me.rank', 1)
            ->assertJsonPath('data.me.tests', 1);

        $this->postJson("/api/v1/questions/{$first['questionId']}/report", ['reason' => 'wrong_answer', 'message' => 'Option B is also right'])->assertCreated();
        $this->getJson("/api/v1/results/{$attempt->public_id}/review")->assertOk();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/question-reports')->assertOk()->assertJsonPath('data.items.0.reason', 'wrong_answer');
        $reportId = $this->getJson('/api/v1/admin/question-reports')->json('data.items.0.id');
        $this->putJson("/api/v1/admin/question-reports/{$reportId}", ['status' => 'resolved'])->assertOk()->assertJsonPath('data.status', 'resolved');
    }

    public function test_a_question_can_be_reported_during_the_test(): void
    {
        $this->withPackages($this->student);
        $start = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated()
            ->assertJsonPath('data.questions.0.reported', false);
        $id = $start->json('data.id');
        $questionId = $start->json('data.questions.0.id');

        $this->postJson("/api/v1/questions/{$questionId}/report", ['reason' => 'wrong_options', 'message' => 'Two options are the same'])->assertCreated();
        $this->postJson("/api/v1/questions/{$questionId}/report", ['reason' => 'nonsense'])->assertUnprocessable();

        // The test keeps running and shows the question as reported (e.g. after a reload).
        $this->getJson("/api/v1/attempts/{$id}")->assertOk()
            ->assertJsonPath('data.status', 'in_progress')
            ->assertJsonPath('data.questions.0.reported', true)
            ->assertJsonPath('data.questions.1.reported', false);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/question-reports')->assertOk()
            ->assertJsonPath('data.items.0.reason', 'wrong_options')
            ->assertJsonPath('data.items.0.message', 'Two options are the same');
    }

    public function test_a_student_cannot_report_a_question_they_were_never_given(): void
    {
        $questionId = StudentAnswer::query()->value('question_id') ?? Question::query()->value('id');

        $this->actingAs($this->student)->postJson("/api/v1/questions/{$questionId}/report", ['reason' => 'typo'])->assertNotFound();
    }

    public function test_a_running_test_answers_only_from_the_device_that_started_it(): void
    {
        $this->withPackages($this->student);
        $phone = $this->student->createToken('spa')->plainTextToken;
        $laptop = $this->student->createToken('spa')->plainTextToken;

        $start = $this->withToken($phone)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated();
        $id = $start->json('data.id');
        $questionId = $start->json('data.questions.0.id');
        $this->app['auth']->forgetGuards();

        $this->withToken($laptop)->getJson("/api/v1/attempts/{$id}")->assertOk()->assertJsonPath('data.otherDevice', true);
        $this->app['auth']->forgetGuards();
        $this->withToken($laptop)->putJson("/api/v1/attempts/{$id}/answers/{$questionId}", ['selected_option' => 'A', 'marked_for_review' => false, 'time_spent' => 5])->assertStatus(409);
        $this->app['auth']->forgetGuards();

        $this->withToken($laptop)->postJson("/api/v1/attempts/{$id}/continue-here")->assertOk()->assertJsonPath('data.otherDevice', false);
        $this->app['auth']->forgetGuards();
        $this->withToken($laptop)->putJson("/api/v1/attempts/{$id}/answers/{$questionId}", ['selected_option' => 'A', 'marked_for_review' => false, 'time_spent' => 5])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->withToken($phone)->postJson("/api/v1/attempts/{$id}/submit")->assertStatus(409);
    }

    public function test_starting_a_custom_test_reports_the_package_it_used(): void
    {
        $this->withPackages($this->student);
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated()
            ->assertJsonPath('data.access.paidWith', 'package')
            ->assertJsonPath('data.access.packageTestsLeft', null);
    }

    public function test_leaving_the_test_window_is_counted(): void
    {
        $this->withPackages($this->student);
        $id = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated()->json('data.id');

        $this->postJson("/api/v1/attempts/{$id}/focus-lost")->assertOk()->assertJsonPath('data.focusLosses', 1);
        $this->postJson("/api/v1/attempts/{$id}/focus-lost")->assertJsonPath('data.focusLosses', 2);
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/results')->assertJsonPath('data.0.focusLosses', 2);
    }

    public function test_leaving_once_more_after_the_last_warning_submits_the_test(): void
    {
        $this->withPackages($this->student);
        $id = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated()->json('data.id');
        $max = $this->getJson("/api/v1/attempts/{$id}")->json('data.integrity.maxWarnings');

        // Before max warnings (1..max-1): the test keeps running.
        for ($i = 1; $i < $max; $i++) {
            $this->postJson("/api/v1/attempts/{$id}/focus-lost")->assertOk();
            $this->assertSame('in_progress', TestAttempt::query()->where('public_id', $id)->value('status'));
        }

        // On reaching max warnings (e.g. 3/3): the server ends the test itself and stays at max.
        $this->postJson("/api/v1/attempts/{$id}/focus-lost")->assertOk()->assertJsonPath('data.focusLosses', $max);
        $attempt = TestAttempt::query()->where('public_id', $id)->firstOrFail();
        $this->assertSame('auto_submitted', $attempt->status);
        $this->assertSame(TestAttempt::REASON_LEFT_WINDOW, $attempt->submit_reason);
        $this->assertSame((int) $max, (int) $attempt->focus_losses);

        // The browser's own submit right after gets the same result, not an error or max+1.
        $this->postJson("/api/v1/attempts/{$id}/submit", ['reason' => 'left_window'])->assertOk();
        $this->assertSame((int) $max, (int) $attempt->fresh()->focus_losses);
    }

    public function test_admin_revenue_and_student_export(): void
    {
        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $this->class12Plan()->id])->assertCreated();
        $sub = Subscription::query()->where('user_id', $this->student->id)->latest('id')->firstOrFail();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$sub->id}/approve")->assertOk();

        $this->getJson('/api/v1/admin/revenue')->assertOk()
            ->assertJsonPath('data.totals.packagesSold', 1)
            ->assertJsonPath('data.totals.allTime', $this->class12Plan()->price);

        $csv = $this->get('/api/v1/admin/students/export')->assertOk()->streamedContent();
        $this->assertStringContainsString($this->student->email, $csv);

        $this->actingAs($this->student)->getJson('/api/v1/admin/revenue')->assertForbidden();
    }
}
