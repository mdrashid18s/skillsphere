<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\TestAttempt;
use App\Models\TestAttemptEvent;
use App\Models\TestResult;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TestLogTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->student = $this->withPackages(User::factory()->create());
    }

    private function startAttempt(): string
    {
        $sub = $this->subtopicOf('projectile-motion', 12);

        return $this->actingAs($this->student)->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ])->assertCreated()->json('data.id');
    }

    public function test_a_test_is_logged_from_start_to_submit(): void
    {
        $id = $this->startAttempt();

        $this->postJson("/api/v1/attempts/{$id}/events", ['events' => [
            ['type' => 'opened', 'data' => ['resumed' => false]],
            ['type' => 'answer_select', 'q' => 1, 'data' => ['option' => 'B']],
            ['type' => 'navigate', 'q' => 2, 'data' => ['from' => 1, 'to' => 2, 'via' => 'next']],
            ['type' => 'tab_hidden', 'q' => 2],
            ['type' => 'tab_visible', 'q' => 2, 'durationMs' => 7400],
        ]])->assertNoContent();
        $this->postJson("/api/v1/attempts/{$id}/focus-lost")->assertOk();
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        $this->assertSame(
            ['started', 'opened', 'answer_select', 'navigate', 'tab_hidden', 'tab_visible', 'warning', 'submitted'],
            TestAttemptEvent::query()->orderBy('id')->pluck('type')->all(),
        );
        $submitted = TestAttemptEvent::query()->where('type', 'submitted')->firstOrFail();
        $this->assertSame('server', $submitted->source);
        $this->assertSame('manual', $submitted->data['reason']);
        $this->assertSame(1, $submitted->data['warnings']);

        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson("/api/v1/admin/test-logs?userId={$this->student->id}")->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.stats.withWarnings', 1)
            ->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.warnings', 1)
            ->assertJsonPath('data.0.counts.tabSwitches', 1)
            ->assertJsonPath('data.0.counts.awaySeconds', 7)
            ->assertJsonPath('data.0.counts.answerClicks', 1);
        // The class shown is the one the test was taken for, not whatever the profile says.
        $this->student->profile()->updateOrCreate([], ['current_class' => 9, 'target_exam' => 'NEET']);
        $this->getJson("/api/v1/admin/test-logs/{$id}")->assertOk()
            ->assertJsonPath('data.attempt.status', 'submitted')
            ->assertJsonPath('data.attempt.student.courses', [SchoolClass::query()->where('level', 12)->value('name')])
            ->assertJsonPath('data.events.0.type', 'started')
            ->assertJsonPath('data.events.2.questionNo', 1)
            ->assertJsonCount(8, 'data.events');
    }

    public function test_logs_show_the_plan_count_and_can_be_picked_by_plan(): void
    {
        $free = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$free}/submit")->assertOk();
        $onPlan = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$onPlan}/submit")->assertOk();
        $plan = Subscription::query()->create([
            'user_id' => $this->student->id, 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'plan_name' => 'Class 12 Basic',
            'amount' => 99, 'test_count' => 30, 'features' => [], 'status' => Subscription::ACTIVE, 'starts_at' => now()->subDay(),
        ]);
        TestAttempt::query()->where('public_id', $onPlan)->update(['subscription_id' => $plan->id]);
        // The first one stands for a free test: drop the package the custom tests were started with.
        TestAttempt::query()->where('public_id', $free)->update(['subscription_id' => null]);
        Subscription::query()->where('user_id', $this->student->id)->whereKeyNot($plan->id)->delete();

        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson('/api/v1/admin/test-logs/students')->assertOk()
            ->assertJsonPath('data.0.plans', ['Class 12 Basic']);
        $this->getJson("/api/v1/admin/test-logs?userId={$this->student->id}")->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.student.plans.0.name', 'Class 12 Basic')
            ->assertJsonPath('meta.student.plans.0.tests', 1)
            ->assertJsonPath('meta.student.freeTests', 1);
        $this->getJson("/api/v1/admin/test-logs?userId={$this->student->id}&plan={$plan->id}")->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $onPlan);
        $this->getJson("/api/v1/admin/test-logs?userId={$this->student->id}&plan=free")->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $free);
    }

    public function test_a_students_logs_carry_their_average_and_best_marks(): void
    {
        $first = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$first}/submit")->assertOk();
        $second = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$second}/submit")->assertOk();
        // 10 of 40 (25%) and a negative score (counted as 0%).
        TestResult::query()->whereHas('attempt', fn ($q) => $q->where('public_id', $first))->update(['score' => 10, 'max_score' => 40]);
        TestResult::query()->whereHas('attempt', fn ($q) => $q->where('public_id', $second))->update(['score' => -2, 'max_score' => 40]);
        $this->startAttempt(); // still running: no result, not counted

        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson("/api/v1/admin/test-logs?userId={$this->student->id}")->assertOk()
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.stats.avgPercent', 12.5)
            ->assertJsonPath('meta.stats.bestPercent', 25);
        // Test results: only the finished tests.
        $this->getJson("/api/v1/admin/test-logs?userId={$this->student->id}&status=completed")->assertOk()
            ->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.id', $second);
        // The list of every student's logs has no single average.
        $this->getJson('/api/v1/admin/test-logs')->assertOk()->assertJsonMissingPath('meta.stats.avgPercent');
    }

    public function test_students_cannot_send_server_events_or_log_others_tests(): void
    {
        $id = $this->startAttempt();

        $this->postJson("/api/v1/attempts/{$id}/events", ['events' => [['type' => 'submitted']]])->assertStatus(422);
        $this->actingAs(User::factory()->create())
            ->postJson("/api/v1/attempts/{$id}/events", ['events' => [['type' => 'opened']]])->assertNotFound();
        $this->assertSame(['started'], TestAttemptEvent::query()->pluck('type')->all());
    }

    public function test_only_admins_can_read_test_logs(): void
    {
        $id = $this->startAttempt();

        $this->getJson('/api/v1/admin/test-logs')->assertForbidden();
        $this->getJson("/api/v1/admin/test-logs/{$id}")->assertForbidden();
    }

    public function test_opening_or_reviewing_flagged_test_reduces_attention_count(): void
    {
        $first = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$first}/focus-lost")->assertOk();
        $this->postJson("/api/v1/attempts/{$first}/submit")->assertOk();

        $second = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$second}/events", ['events' => [
            ['type' => 'tab_hidden', 'q' => 1],
        ]])->assertNoContent();
        $this->postJson("/api/v1/attempts/{$second}/submit")->assertOk();

        $clean = $this->startAttempt();
        $this->postJson("/api/v1/attempts/{$clean}/submit")->assertOk();

        $admin = User::factory()->superAdmin()->create();

        // Dashboard and ?flagged=1&days=7 match 1:1 with 2 unreviewed flagged tests.
        $this->actingAs($admin)->getJson('/api/v1/admin/overview')->assertOk()
            ->assertJsonPath('data.attention.flaggedTests', 2);

        $this->getJson('/api/v1/admin/test-logs?flagged=1&days=7')->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.stats.unreviewedFlagged', 2);

        // Opening one flagged test log automatically marks it reviewed and reduces the count to 1.
        $this->getJson("/api/v1/admin/test-logs/{$first}")->assertOk()
            ->assertJsonPath('data.attempt.flagged', true);
        $this->assertNotNull(TestAttempt::query()->where('public_id', $first)->value('flagged_reviewed_at'));

        $this->getJson('/api/v1/admin/overview')->assertOk()
            ->assertJsonPath('data.attention.flaggedTests', 1);

        // Mark all remaining flagged tests in last 7 days as reviewed -> count drops to 0.
        $this->postJson('/api/v1/admin/test-logs/review-flagged', ['days' => 7])->assertOk()
            ->assertJsonPath('data.reviewed', 1);

        $this->getJson('/api/v1/admin/overview')->assertOk()
            ->assertJsonPath('data.attention.flaggedTests', 0);

        $this->getJson('/api/v1/admin/test-logs?flagged=1&days=7')->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.stats.unreviewedFlagged', 0);
    }

    public function test_admin_can_fetch_submitted_attempt_result_and_questions(): void
    {
        $id = $this->startAttempt();

        $this->getJson("/api/v1/admin/results/attempts/{$id}")->assertForbidden();

        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson("/api/v1/admin/results/attempts/{$id}")->assertStatus(409);

        $this->actingAs($this->student)->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        $this->actingAs($admin)->getJson("/api/v1/admin/results/attempts/{$id}")->assertOk()
            ->assertJsonPath('data.student.userId', (string) $this->student->id)
            ->assertJsonPath('data.result.attemptId', $id)
            ->assertJsonStructure([
                'data' => [
                    'student' => ['userId', 'name', 'email', 'mobile'],
                    'result' => ['attemptId', 'title', 'score', 'maxScore', 'correct', 'incorrect', 'unattempted'],
                    'questions' => [['id', 'number', 'text', 'options', 'selected', 'correctOption', 'explanation']],
                ],
            ]);
    }
}
