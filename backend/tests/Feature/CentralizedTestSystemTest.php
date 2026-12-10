<?php

namespace Tests\Feature;

use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\Question;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\CentralizedTestSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * End-to-end verification of SkillSphere Centralized Admin-Controlled Test Management & Student Access:
 *  - Admin creates, organizes, edits (unpublished), publishes, and unpublishes tests from the Question Bank
 *  - Seeder creates 5 Free Tests available identically to every registered student
 *  - Paid Plan tests validate active, unexpired subscriptions assigned to that specific test
 *  - Expired or unassigned plans are strictly blocked
 *  - Attempts are isolated per student, answers/keys are never leaked before submit, and historical records stay immutable
 *  - Test-wise ranking & Easy/Medium/Hard leaderboards compare valid submissions without mixing difficulty levels
 */
class CentralizedTestSystemTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([CatalogSeeder::class, PlanSeeder::class]);
        (new SampleQuestionSeeder)->run(8);
        $this->admin = User::factory()->superAdmin()->create();
    }

    public function test_admin_draft_edit_publish_unpublish_and_identical_student_questions(): void
    {
        $questions = Question::query()->where('status', 'active')->where('difficulty', 'easy')->orderBy('id')->limit(6)->pluck('id')->all();

        // 1. Admin creates a draft test mixing selected Question Bank items
        $created = $this->actingAs($this->admin)->postJson('/api/v1/admin/managed-tests', [
            'title' => 'Centralized Algebra Sprint',
            'description' => 'Fixed curated test for all registered students.',
            'level' => 'easy',
            'access_type' => 'free',
            'max_attempts' => 1,
            'duration_minutes' => 25,
            'marks_per_question' => 4,
            'negative_marks' => 1,
            'question_ids' => array_slice($questions, 0, 4),
        ])->assertCreated()->json('data');

        $testId = $created['test']['id'];
        $this->assertSame('draft', $created['test']['status']);
        $this->assertSame(4, $created['test']['totalQuestions']);

        // 2. While unpublished (draft), Student CANNOT see or start it
        $studentA = User::factory()->create(['name' => 'Aarav Sharma']);
        $studentB = User::factory()->create(['name' => 'Diya Verma']);

        $listRes = $this->actingAs($studentA)->getJson('/api/v1/published-tests')
            ->assertOk()->json('data');
        $this->assertSame([], $listRes['freeTests']);
        $this->assertSame([], $listRes['paidTests']);

        $this->actingAs($studentA)->postJson("/api/v1/published-tests/{$testId}/start")
            ->assertNotFound();

        // 3. Admin reorders & adds questions while still unpublished
        $reordered = array_reverse($questions);
        $this->actingAs($this->admin)->putJson("/api/v1/admin/managed-tests/{$testId}", [
            'question_ids' => $reordered,
        ])->assertOk()->assertJsonPath('data.test.totalQuestions', count($reordered));

        // 4. Admin publishes the test
        $this->actingAs($this->admin)->postJson("/api/v1/admin/managed-tests/{$testId}/publish")
            ->assertOk()
            ->assertJsonPath('data.test.status', 'published');

        // The student's list carries the test's own marking and the course's screen lock (for the instructions screen).
        $this->actingAs($studentA)->getJson('/api/v1/published-tests')->assertOk()
            ->assertJsonPath('data.freeTests.0.marksPerQuestion', 4)
            ->assertJsonPath('data.freeTests.0.negativeMarks', 1)
            ->assertJsonPath('data.freeTests.0.integrity.screenLock', true)
            ->assertJsonStructure(['data' => ['freeTests' => [['integrity' => ['screenLock', 'maxWarnings']]]]]);

        // Published test locks structural question modifications until unpublished
        $this->actingAs($this->admin)->putJson("/api/v1/admin/managed-tests/{$testId}", [
            'question_ids' => array_slice($questions, 0, 3),
        ])->assertStatus(422)->assertJsonPath('code', 'test_is_published');

        // 5. Student A and Student B receive the EXACT SAME ordered questions WITHOUT answer keys
        $attemptA = $this->actingAs($studentA)->postJson("/api/v1/published-tests/{$testId}/start")
            ->assertCreated()->json('data');

        $jsonA = json_encode($attemptA);
        $this->assertStringNotContainsString('is_correct', $jsonA);
        $this->assertStringNotContainsString('correct', strtolower(implode(',', array_keys($attemptA['questions'][0]))));
        $this->assertStringNotContainsString('explanation', $jsonA);

        $idsA = array_column($attemptA['questions'], 'id');
        $this->assertSame(array_map('strval', $reordered), $idsA);

        // Student A answers Q1 & Q2 right, Q3 wrong and submits
        $modelA = TestAttempt::query()->where('public_id', $attemptA['id'])->with('answers.question.options')->firstOrFail();
        foreach ($modelA->answers as $idx => $ans) {
            if ($idx < 2) {
                $display = $ans->displayKeyFor($ans->question->correctLabel());
                $this->actingAs($studentA)->putJson("/api/v1/attempts/{$attemptA['id']}/answers/{$ans->question_id}", [
                    'selected_option' => $display,
                    'marked_for_review' => false,
                    'time_spent' => 15,
                ])->assertOk();
            } elseif ($idx === 2) {
                $wrongLabel = collect(['A', 'B', 'C', 'D'])->first(fn ($l) => $l !== $ans->question->correctLabel());
                $display = $ans->displayKeyFor($wrongLabel);
                $this->actingAs($studentA)->putJson("/api/v1/attempts/{$attemptA['id']}/answers/{$ans->question_id}", [
                    'selected_option' => $display,
                    'marked_for_review' => false,
                    'time_spent' => 10,
                ])->assertOk();
            }
        }
        $resA = $this->actingAs($studentA)->postJson("/api/v1/attempts/{$attemptA['id']}/submit")
            ->assertOk()->json('data');
        // 2 * 4 - 1 = 7
        $this->assertSame(7, $resA['score']);
        $this->assertSame(2, $resA['correct']);
        $this->assertSame(1, $resA['incorrect']);
        $this->assertSame(count($reordered) - 3, $resA['unattempted']);

        // Student A hit max_attempts=1: blocked on 2nd start with upgrade code
        $this->actingAs($studentA)->postJson("/api/v1/published-tests/{$testId}/start")
            ->assertStatus(402)
            ->assertJsonPath('code', 'free_test_limit_reached');

        // Student B gets identical question IDs in identical order, answers 4 right (score = 16)
        $attemptB = $this->actingAs($studentB)->postJson("/api/v1/published-tests/{$testId}/start")
            ->assertCreated()->json('data');
        $this->assertSame($idsA, array_column($attemptB['questions'], 'id'));

        $modelB = TestAttempt::query()->where('public_id', $attemptB['id'])->with('answers.question.options')->firstOrFail();
        foreach ($modelB->answers->take(4) as $ans) {
            $display = $ans->displayKeyFor($ans->question->correctLabel());
            $this->actingAs($studentB)->putJson("/api/v1/attempts/{$attemptB['id']}/answers/{$ans->question_id}", [
                'selected_option' => $display,
                'marked_for_review' => false,
                'time_spent' => 12,
            ])->assertOk();
        }
        $this->actingAs($studentB)->postJson("/api/v1/attempts/{$attemptB['id']}/submit")->assertOk();

        // 6. Test-wise leaderboard compares Student B (#1) over Student A (#2)
        $board = $this->actingAs($studentA)->getJson("/api/v1/published-tests/{$testId}/leaderboard")
            ->assertOk()->json('data');
        $this->assertSame(2, $board['participants']);
        $this->assertSame('Diya Verma', $board['rows'][0]['name']);
        $this->assertSame(1, $board['rows'][0]['rank']);
        $this->assertSame('Aarav Sharma', $board['rows'][1]['name']);
        $this->assertSame(2, $board['rows'][1]['rank']);

        // 7. Admin unpublishes test -> Student records remain intact, cannot alter historical questions, cannot delete test with attempts
        $this->actingAs($this->admin)->postJson("/api/v1/admin/managed-tests/{$testId}/unpublish")
            ->assertOk()
            ->assertJsonPath('data.test.status', 'unpublished');

        $this->actingAs($this->admin)->putJson("/api/v1/admin/managed-tests/{$testId}", [
            'question_ids' => array_slice($questions, 0, 2),
        ])->assertStatus(422)->assertJsonPath('code', 'test_has_attempts');

        $this->actingAs($this->admin)->deleteJson("/api/v1/admin/managed-tests/{$testId}")
            ->assertStatus(422)->assertJsonPath('code', 'test_has_attempts');

        // Historical result stays untouched!
        $this->actingAs($studentA)->getJson("/api/v1/results/{$attemptA['id']}")
            ->assertOk()->assertJsonPath('data.score', 7);
    }

    public function test_seeder_provides_five_free_tests_and_paid_plan_gating_enforces_expiry(): void
    {
        $this->seed(CentralizedTestSeeder::class);

        // Free tests are per course: a Class 12 student gets the five Class 12 ones.
        $student = User::factory()->create();
        $student->profile()->updateOrCreate([], ['current_class' => 12]);
        $catalog = $this->actingAs($student)->getJson('/api/v1/published-tests')
            ->assertOk()->json('data');

        $this->assertCount(5, $catalog['freeTests']);
        foreach ($catalog['freeTests'] as $ft) {
            $this->assertSame('available', $ft['studentStatus']);
        }

        // Create a dedicated Paid Plan test for a specific Plan
        $planA = Plan::query()->where('is_active', true)->orderBy('id')->firstOrFail();
        $planB = Plan::query()->where('is_active', true)->whereKeyNot($planA->id)->firstOrFail();
        $questions = Question::query()->where('status', 'active')->orderBy('id')->limit(5)->pluck('id')->all();

        $paid = $this->actingAs($this->admin)->postJson('/api/v1/admin/managed-tests', [
            'title' => 'Exclusive Pro Mock Paper',
            'class_id' => $planA->class_id,
            'entrance_exam_id' => $planA->entrance_exam_id,
            'level' => 'medium',
            'access_type' => 'paid',
            'max_attempts' => 2,
            'duration_minutes' => 20,
            'marks_per_question' => 4,
            'negative_marks' => 1,
            'question_ids' => $questions,
            'plan_ids' => [$planA->id],
        ])->assertCreated()->json('data');

        $paidId = $paid['test']['id'];
        $this->actingAs($this->admin)->postJson("/api/v1/admin/managed-tests/{$paidId}/publish")->assertOk();

        // Student without plan cannot start paid test
        $this->actingAs($student)->postJson("/api/v1/published-tests/{$paidId}/start")
            ->assertStatus(402)->assertJsonPath('code', 'plan_required');

        // Student owning an unrelated Plan B still cannot access Plan A's paid test
        Subscription::query()->create([
            'user_id' => $student->id,
            'plan_id' => $planB->id,
            'class_id' => $planB->class_id,
            'entrance_exam_id' => $planB->entrance_exam_id,
            'plan_name' => $planB->name,
            'amount' => $planB->price,
            'test_count' => $planB->test_count,
            'status' => Subscription::ACTIVE,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDays(30),
        ]);
        $this->actingAs($student)->postJson("/api/v1/published-tests/{$paidId}/start")
            ->assertStatus(402)->assertJsonPath('code', 'plan_required');

        // Student owning an EXPIRED Plan A is rejected with subscription_expired and catalog status = 'expired'
        $expiredSub = Subscription::query()->create([
            'user_id' => $student->id,
            'plan_id' => $planA->id,
            'class_id' => $planA->class_id,
            'entrance_exam_id' => $planA->entrance_exam_id,
            'plan_name' => $planA->name,
            'amount' => $planA->price,
            'test_count' => $planA->test_count,
            'status' => Subscription::ACTIVE,
            'starts_at' => now()->subDays(40),
            'ends_at' => now()->subDay(),
        ]);
        $this->actingAs($student)->postJson("/api/v1/published-tests/{$paidId}/start")
            ->assertStatus(402)->assertJsonPath('code', 'subscription_expired');

        // Free tests still remain accessible!
        $freeId = $catalog['freeTests'][0]['id'];
        $freeAttempt = $this->actingAs($student)->postJson("/api/v1/published-tests/{$freeId}/start")
            ->assertCreated()->json('data');
        $this->actingAs($student)->postJson("/api/v1/attempts/{$freeAttempt['id']}/submit")->assertOk();

        // Renew Plan A -> paid test unlocks and starts cleanly, linking subscription_id
        $expiredSub->update(['ends_at' => now()->addDays(30)]);
        $paidAttempt = $this->actingAs($student)->postJson("/api/v1/published-tests/{$paidId}/start")
            ->assertCreated()->json('data');
        $this->assertSame('package', $paidAttempt['access']['paidWith']);
    }

    public function test_easy_medium_hard_leaderboards_remain_isolated_by_difficulty(): void
    {
        $exam = EntranceExam::query()->where('slug', 'jee-main')->firstOrFail();
        $subjects = Subject::query()->where('entrance_exam_id', $exam->id)->where('is_active', true)->get();
        $easyStudent = User::factory()->create(['name' => 'Easy Scorer']);
        $mediumStudent = User::factory()->create(['name' => 'Medium Scorer']);

        // Easy student finishes every JEE Main subject at EASY via centralized curated tests
        foreach ($subjects as $subj) {
            $qs = Question::query()->where('subject_id', $subj->id)->where('status', 'active')->limit(5)->pluck('id')->all();
            if (empty($qs)) {
                $qs = Question::query()->where('status', 'active')->limit(5)->pluck('id')->all();
            }
            $t = $this->actingAs($this->admin)->postJson('/api/v1/admin/managed-tests', [
                'title' => "JEE Easy {$subj->name}",
                'entrance_exam_id' => $exam->id,
                'subject_ids' => [$subj->id],
                'level' => 'easy',
                'access_type' => 'free',
                'duration_minutes' => 15,
                'marks_per_question' => 4,
                'negative_marks' => 1,
                'question_ids' => $qs,
            ])->assertCreated()->json('data.test.id');
            $this->actingAs($this->admin)->postJson("/api/v1/admin/managed-tests/{$t}/publish")->assertOk();

            $a = $this->actingAs($easyStudent)->postJson("/api/v1/published-tests/{$t}/start")->assertCreated()->json('data');
            $m = TestAttempt::query()->where('public_id', $a['id'])->with('answers.question.options')->firstOrFail();
            foreach ($m->answers as $ans) {
                $this->actingAs($easyStudent)->putJson("/api/v1/attempts/{$a['id']}/answers/{$ans->question_id}", [
                    'selected_option' => $ans->displayKeyFor($ans->question->correctLabel()),
                    'marked_for_review' => false,
                    'time_spent' => 12,
                ])->assertOk();
            }
            $this->actingAs($easyStudent)->postJson("/api/v1/attempts/{$a['id']}/submit")->assertOk();
        }

        // Easy leaderboard ranks Easy Scorer, while Medium leaderboard does NOT rank Easy Scorer
        $easyBoard = $this->actingAs($mediumStudent)
            ->getJson("/api/v1/leaderboard/overall?category=entrance&ownerId={$exam->id}&level=easy")
            ->assertOk()->json('data');
        $this->assertSame(1, $easyBoard['totalRanked']);
        $this->assertSame('Easy Scorer', $easyBoard['rows'][0]['name']);

        $mediumBoard = $this->actingAs($mediumStudent)
            ->getJson("/api/v1/leaderboard/overall?category=entrance&ownerId={$exam->id}&level=medium")
            ->assertOk()->json('data');
        $this->assertSame(0, $mediumBoard['totalRanked']);
    }

    public function test_admin_preview_shows_the_student_test_screen_without_answers_or_an_attempt(): void
    {
        $questions = Question::query()->where('status', 'active')->orderBy('id')->limit(3)->pluck('id')->all();
        $testId = $this->actingAs($this->admin)->postJson('/api/v1/admin/managed-tests', [
            'title' => 'Preview Me',
            'level' => 'easy',
            'access_type' => 'free',
            'duration_minutes' => 30,
            'marks_per_question' => 4,
            'negative_marks' => 0,
            'question_ids' => array_reverse($questions),
        ])->assertCreated()->json('data.test.id');

        $preview = $this->actingAs($this->admin)->getJson("/api/v1/admin/managed-tests/{$testId}/preview")
            ->assertOk()
            ->assertJsonPath('data.test.title', 'Preview Me')
            ->assertJsonPath('data.test.durationMinutes', 30)
            ->assertJsonPath('data.test.negativeMarks', 0)
            ->assertJsonPath('data.test.totalQuestions', 3)
            ->assertJsonStructure(['data' => ['test' => ['integrity' => ['screenLock', 'maxWarnings']], 'questions' => [['id', 'number', 'multiple', 'text', 'textHtml', 'imageUrl', 'options' => [['key', 'text', 'html', 'imageUrl']]]]]])
            ->json('data');

        // Same order as the admin set it (and as students get it); no right answers anywhere.
        $this->assertSame(array_map('strval', array_reverse($questions)), array_column($preview['questions'], 'id'));
        $this->assertSame(['A', 'B', 'C', 'D'], array_column($preview['questions'][0]['options'], 'key'));
        $json = json_encode($preview);
        $this->assertStringNotContainsString('isCorrect', $json);
        $this->assertStringNotContainsString('correctLabel', $json);
        $this->assertArrayNotHasKey('explanation', $preview['questions'][0]);
        $this->assertSame(0, TestAttempt::query()->where('test_id', $testId)->count());

        // Students can't use it.
        $this->actingAs(User::factory()->create())->getJson("/api/v1/admin/managed-tests/{$testId}/preview")->assertForbidden();
    }
}
