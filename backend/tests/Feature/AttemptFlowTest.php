<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\PerformanceAnalytic;
use App\Models\SchoolClass;
use App\Models\Subtopic;
use App\Models\TestAttempt;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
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
        $this->student = User::factory()->create();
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
            'subtopic_id' => $sub->id,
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
        // Subtopic first: all 8 Projectile Motion questions are used before related ones.
        $this->assertSame(8, collect($attempt['questions'])->where('subtopic', 'Projectile Motion')->count());
    }

    public function test_two_submissions_same_day_and_subject_share_one_analytics_row(): void
    {
        $other = User::factory()->create();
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

    public function test_only_one_attempt_in_progress(): void
    {
        $first = $this->start();
        $this->postJson('/api/v1/attempts', $this->selection())->assertStatus(409)->assertJsonPath('code', 'attempt_in_progress')->assertJsonPath('errors.attemptId.0', $first['id']);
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
        $this->assertTrue($restored['answers'][3]['markedForReview']);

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
    }

    public function test_server_rejects_answers_after_expiry_and_auto_submits(): void
    {
        $attempt = $this->start();
        $qid = $attempt['questions'][0]['id'];

        $this->travel(61)->minutes();

        $this->putJson("/api/v1/attempts/{$attempt['id']}/answers/{$qid}", ['selected_option' => 'A', 'marked_for_review' => false, 'time_spent' => 5])
            ->assertOk()->assertJsonPath('data.status', 'auto_submitted');

        $model = TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail();
        $this->assertNull($model->answers()->first()->selected_label);
        $this->assertTrue($model->submitted_at->equalTo($model->expires_at));
        $this->getJson("/api/v1/results/{$attempt['id']}")->assertOk()->assertJsonPath('data.status', 'auto_submitted');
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
        $other = User::factory()->create();
        $this->actingAs($other)->getJson("/api/v1/attempts/{$attempt['id']}")->assertNotFound();
        $this->actingAs($other)->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertNotFound();
    }

    public function test_inconsistent_selection_is_rejected(): void
    {
        $sel = $this->selection();
        $sel['topic_id'] = $this->subtopicOf('friction', 12)->topic_id;
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $sel)->assertStatus(422)->assertJsonStructure(['errors' => ['subtopic_id']]);
    }
}
