<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\PerformanceAnalytic;
use App\Models\PlatformSetting;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\TestAttempt;
use App\Models\Topic;
use App\Models\User;
use App\Services\Testing\TestRules;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class AttemptFlowTest extends TestCase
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

    private function selection(): array
    {
        $class = SchoolClass::query()->where('level', 12)->firstOrFail();
        $sub = $this->subtopicOf('projectile-motion', 12);

        return [
            'category' => 'class',
            'class_id' => $class->id,
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
        ];
    }

    private function start(): array
    {
        return $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->selection())->assertCreated()->json('data');
    }

    public function test_starting_returns_50_questions_without_answer_key(): void
    {
        $attempt = $this->start();

        $this->assertCount(50, $attempt['questions']);
        $this->assertEquals(60, $attempt['durationMinutes']);
        $json = json_encode($attempt);
        $this->assertStringNotContainsString('is_correct', $json);
        $this->assertStringNotContainsString('correct', strtolower(implode(',', array_keys($attempt['questions'][0]))));
        $this->assertStringNotContainsString('explanation', $json);
        // Topic first: the whole topic's questions are used before the rest of the subject; no subtopics are shown.
        $topic = $this->subtopicOf('projectile-motion', 12)->topic;
        $inTopic = Question::query()->where('topic_id', $topic->id)->where('status', 'active')->count();
        $this->assertSame(min(50, $inTopic), collect($attempt['questions'])->where('topic', $topic->name)->count());
        $this->assertArrayNotHasKey('subtopic', $attempt['questions'][0]);
    }

    public function test_two_submissions_same_day_and_subject_share_one_analytics_row(): void
    {
        $other = $this->withPackages(User::factory()->create());
        foreach ([$this->student, $other] as $user) {
            $id = $this->actingAs($user)->postJson('/api/v1/attempts', $this->selection())->assertCreated()->json('data.id');
            $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();
        }

        $subjectRows = PerformanceAnalytic::query()->where('dimension', 'subject')->get();
        $platformRows = PerformanceAnalytic::query()->where('dimension', 'platform')->get();
        $this->assertCount(1, $subjectRows);
        $this->assertCount(1, $platformRows);
        $this->assertSame(2, (int) $subjectRows->first()->attempts);
        $this->assertSame(2, (int) $platformRows->first()->attempts);
    }

    public function test_starting_a_new_test_ends_the_one_left_running(): void
    {
        $first = $this->start();
        $second = $this->postJson('/api/v1/attempts', $this->selection())->assertCreated()->json('data.id');

        $this->assertNotSame($first['id'], $second);
        $left = TestAttempt::query()->where('public_id', $first['id'])->firstOrFail();
        $this->assertSame(TestAttempt::AUTO_SUBMITTED, $left->status);
        $this->assertSame(TestAttempt::REASON_LEFT_WINDOW, $left->submit_reason);
        $this->assertSame(1, TestAttempt::query()->where('user_id', $this->student->id)->where('status', TestAttempt::IN_PROGRESS)->count());
    }

    public function test_answers_persist_and_restore_and_grading_matches_key(): void
    {
        $attempt = $this->start();
        $model = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail();

        // Answer the first 10 correctly (translating stored label → displayed key) and next 5 wrong.
        foreach ($model->answers()->with('question.options')->get()->take(15) as $i => $row) {
            $key = $row->displayKeyFor($row->question->correctLabel());
            if ($i >= 10) {
                $key = collect(['A', 'B', 'C', 'D'])->first(fn ($k) => $k !== $key);
            }
            $this->putJson("/api/v1/attempts/{$attempt['id']}/answers/{$row->question_id}", ['selected_option' => $key, 'marked_for_review' => $i === 3, 'time_spent' => 30])
                ->assertOk()->assertJsonPath('data.status', 'in_progress');
        }

        $restored = $this->getJson("/api/v1/attempts/{$attempt['id']}")->assertOk()->json('data');
        $this->assertSame(15, collect($restored['answers'])->whereNotNull('selected')->count());
        // Question 4 was marked for review but has an answer: it is simply answered.
        $this->assertFalse($restored['answers'][3]['markedForReview']);

        // Review is not available before submission.
        $this->getJson("/api/v1/results/{$attempt['id']}/review")->assertStatus(409);

        $result = $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk()->json('data');
        $this->assertSame(10, $result['correct']);
        $this->assertSame(5, $result['incorrect']);
        $this->assertSame(35, $result['unattempted']);
        $this->assertSame(10 * 4 - 5, $result['score']);
        $this->assertSame('submitted', $result['status']);

        $review = $this->getJson("/api/v1/results/{$attempt['id']}/review")->assertOk()->json('data');
        $this->assertCount(50, $review);
        $this->assertSame($review[0]['selected'], $review[0]['correctOption']);
        $this->assertNotEmpty($review[0]['explanation']);

        $dash = $this->getJson('/api/v1/dashboard')->assertOk()->json('data');
        $this->assertFalse($dash['isFirstTime']);
        $this->assertSame(1, $dash['testsCompleted']);
        $this->assertGreaterThan(0, $dash['skillScore']);
        // Overall percentage of marks: 35 of 200 = 17.5%.
        $this->assertEquals(17.5, $dash['overallPercent']);
        // Best score: the only test so far, linked to its result.
        $this->assertEquals(17.5, $dash['bestTest']['percent']);
        $this->assertSame($attempt['id'], $dash['bestTest']['attemptId']);
    }

    public function test_the_time_on_a_question_left_unanswered_is_kept_for_the_result(): void
    {
        $attempt = $this->start();
        $this->saveAnswer($attempt, 2, ['selected_option' => null, 'time_spent' => 14])->assertOk();

        $row = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail()
            ->answers()->where('question_id', $attempt['questions'][2]['id'])->firstOrFail();
        $this->assertSame(14, $row->time_spent);
        $this->assertNull($row->selected_label);
        $this->assertNull($row->answered_at);

        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk();
        $this->getJson("/api/v1/results/{$attempt['id']}/review")->assertOk()
            ->assertJsonPath('data.2.timeSpent', 14)->assertJsonPath('data.2.selected', null);
    }

    private function saveAnswer(array $attempt, int $index, array $extra = []): TestResponse
    {
        $qid = $attempt['questions'][$index]['id'];

        return $this->putJson("/api/v1/attempts/{$attempt['id']}/answers/{$qid}", ['selected_option' => 'A', 'marked_for_review' => false, 'time_spent' => 5, ...$extra]);
    }

    public function test_server_rejects_answers_after_expiry_and_auto_submits_when_the_device_was_online_at_the_end(): void
    {
        $attempt = $this->start();

        $this->travel(59)->minutes();
        $this->saveAnswer($attempt, 1)->assertOk(); // in contact in the last minute
        $this->travel(2)->minutes();

        $this->saveAnswer($attempt, 0)->assertOk()->assertJsonPath('data.status', 'auto_submitted');

        $model = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail();
        $this->assertNull($model->answers()->first()->selected_label);
        $this->assertTrue($model->submitted_at->equalTo($model->expires_at));
        $this->getJson("/api/v1/results/{$attempt['id']}")->assertOk()->assertJsonPath('data.status', 'auto_submitted');
    }

    public function test_answers_made_offline_before_time_up_still_count_when_they_sync_late(): void
    {
        $attempt = $this->start();
        $model = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail();
        $startedAt = $model->started_at->copy();

        $this->travel(10)->minutes();
        $this->saveAnswer($attempt, 0)->assertOk();
        // Offline from minute 10; back online at minute 70.
        $this->travel(60)->minutes();

        $this->saveAnswer($attempt, 1, ['answered_at' => $startedAt->copy()->addMinutes(40)->toIso8601String()])
            ->assertOk()->assertJsonPath('data.status', 'in_progress')->assertJsonMissingPath('data.ignored');
        // Chosen after time was up, or with no time recorded: ignored.
        $this->saveAnswer($attempt, 2, ['answered_at' => $startedAt->copy()->addMinutes(65)->toIso8601String()])->assertOk()->assertJsonPath('data.ignored', true);
        $this->saveAnswer($attempt, 3)->assertOk()->assertJsonPath('data.ignored', true);

        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk()->assertJsonPath('data.status', 'auto_submitted');

        $model->refresh();
        $answers = $model->answers()->get();
        $this->assertNotNull($answers[1]->selected_label);
        $this->assertNull($answers[2]->selected_label);
        $this->assertNull($answers[3]->selected_label);
        $this->assertSame(1, (int) $model->late_answers);
        $this->assertTrue($model->submitted_at->equalTo($model->expires_at));
    }

    public function test_an_attempt_offline_at_the_end_is_auto_submitted_once_the_offline_window_closes(): void
    {
        $attempt = $this->start();

        $this->travel(70)->minutes();
        Artisan::call('attempts:sweep-expired');
        $this->assertSame('in_progress', TestAttempt::query()->where('public_id', $attempt['id'])->value('status'));

        $this->travel(6)->minutes();
        Artisan::call('attempts:sweep-expired');
        $this->assertSame('auto_submitted', TestAttempt::query()->where('public_id', $attempt['id'])->value('status'));
        $this->saveAnswer($attempt, 0, ['answered_at' => now()->subMinutes(40)->toIso8601String()])->assertOk()->assertJsonPath('data.status', 'auto_submitted');
    }

    public function test_leaving_the_test_screen_auto_submits_with_the_reason(): void
    {
        $attempt = $this->start();
        $this->saveAnswer($attempt, 0)->assertOk();
        $this->travel(5)->minutes();

        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit", ['reason' => 'left_window'])->assertOk()
            ->assertJsonPath('data.status', 'auto_submitted')
            ->assertJsonPath('data.submitReason', 'left_window');

        $model = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail();
        $this->assertSame('left_window', $model->submit_reason);
        $this->assertSame(1, (int) $model->focus_losses);
        $this->assertTrue($model->submitted_at->lessThan($model->expires_at));

        // A normal submit has no reason; an unknown reason is refused.
        $second = $this->actingAs($this->withPackages(User::factory()->create()))->postJson('/api/v1/attempts', $this->selection())->assertCreated()->json('data');
        $this->postJson("/api/v1/attempts/{$second['id']}/submit", ['reason' => 'bored'])->assertUnprocessable();
        $this->postJson("/api/v1/attempts/{$second['id']}/submit")->assertOk()->assertJsonPath('data.status', 'submitted')->assertJsonPath('data.submitReason', null);
    }

    public function test_review_later_is_only_for_unanswered_questions(): void
    {
        $attempt = $this->start();
        $this->saveAnswer($attempt, 0, ['marked_for_review' => true])->assertOk();
        $this->saveAnswer($attempt, 1, ['selected_option' => null, 'marked_for_review' => true])->assertOk();

        // Question 1 has an answer, so it is simply "answered"; question 2 stays marked.
        $answers = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail()->answers();
        $this->assertFalse((clone $answers)->where('question_id', $attempt['questions'][0]['id'])->value('marked_for_review'));
        $this->assertTrue($answers->where('question_id', $attempt['questions'][1]['id'])->value('marked_for_review'));
        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk();
    }

    public function test_the_server_submits_once_the_warnings_are_used_up(): void
    {
        PlatformSetting::put(TestRules::INTEGRITY_KEY, ['screen_lock' => 1, 'max_warnings' => 2]);
        $attempt = $this->start();

        // First time: a warning only.
        $this->postJson("/api/v1/attempts/{$attempt['id']}/focus-lost")->assertOk()->assertJsonPath('data.focusLosses', 1);
        $this->assertSame('in_progress', TestAttempt::query()->where('public_id', $attempt['id'])->value('status'));

        // Reaching max warnings (2/2): the server ends the test right at 2, not 3/2.
        $this->postJson("/api/v1/attempts/{$attempt['id']}/focus-lost")->assertOk()->assertJsonPath('data.focusLosses', 2);
        $model = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail();
        $this->assertSame('auto_submitted', $model->status);
        $this->assertSame('left_window', $model->submit_reason);
    }

    public function test_scheduled_sweep_auto_submits_abandoned_attempts(): void
    {
        $attempt = $this->start();
        $this->travel(2)->hours();
        Artisan::call('attempts:sweep-expired');

        $this->assertSame('auto_submitted', TestAttempt::query()->where('public_id', $attempt['id'])->value('status'));
    }

    public function test_students_cannot_access_other_students_attempts(): void
    {
        $attempt = $this->start();
        $other = $this->withPackages(User::factory()->create());
        $this->actingAs($other)->getJson("/api/v1/attempts/{$attempt['id']}")->assertNotFound();
        $this->actingAs($other)->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertNotFound();
    }

    public function test_inconsistent_selection_is_rejected(): void
    {
        $sel = $this->selection();
        $sel['topic_id'] = Topic::query()->where('subject_id', '!=', $sel['subject_id'])->value('id');
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $sel)->assertStatus(422)->assertJsonStructure(['errors' => ['topic_id']]);
    }
}
