<?php

namespace Tests\Feature;

use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\Question;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\PyqPaperSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PyqPackageAccessTest extends TestCase
{
    use RefreshDatabase;

    private function setupNeetPyqs(): array
    {
        $this->seed([CatalogSeeder::class, PlanSeeder::class]);
        config(['testing.paper_min_questions' => 2]);

        $exam = EntranceExam::query()->where('slug', 'neet')->firstOrFail();
        $subject = Subject::query()->where('entrance_exam_id', $exam->id)->where('name', 'Physics')->firstOrFail();
        $topic = $subject->topics()->firstOrFail();
        $subtopic = $topic->defaultSubtopic();

        // Seed 3 PYQ questions (2 in 2024, 1 in 2023) + 2 regular practice questions
        foreach ([2024, 2024, 2023] as $idx => $yr) {
            $q = Question::query()->create([
                'category_id' => $exam->category_id,
                'entrance_exam_id' => $exam->id,
                'subject_id' => $subject->id,
                'topic_id' => $topic->id,
                'subtopic_id' => $subtopic->id,
                'difficulty' => 'medium',
                'text' => "NEET PYQ sample #{$idx} ({$yr})",
                'explanation' => 'Explanation',
                'marks' => 4,
                'status' => 'active',
                'source' => Question::SOURCE_PYQ,
                'year' => $yr,
            ]);
            foreach (['A', 'B', 'C', 'D'] as $label) {
                $q->options()->create(['label' => $label, 'text' => "Opt {$label} {$q->id}", 'is_correct' => $label === 'A']);
            }
        }

        foreach ([1, 2] as $idx) {
            $q = Question::query()->create([
                'category_id' => $exam->category_id,
                'entrance_exam_id' => $exam->id,
                'subject_id' => $subject->id,
                'topic_id' => $topic->id,
                'subtopic_id' => $subtopic->id,
                'difficulty' => 'easy',
                'text' => "Practice Q #{$idx}",
                'explanation' => 'Practice exp',
                'marks' => 4,
                'status' => 'active',
                'source' => 'practice',
            ]);
            foreach (['A', 'B', 'C', 'D'] as $label) {
                $q->options()->create(['label' => $label, 'text' => "Opt {$label} {$q->id}", 'is_correct' => $label === 'A']);
            }
        }

        $basic = Plan::query()->where('entrance_exam_id', $exam->id)->where('name', 'like', '% Basic')->firstOrFail();
        $intermediate = Plan::query()->where('entrance_exam_id', $exam->id)->where('name', 'like', '% Intermediate')->firstOrFail();
        $advance = Plan::query()->where('entrance_exam_id', $exam->id)->where('name', 'like', '% Advance')->firstOrFail();

        return compact('exam', 'subject', 'topic', 'basic', 'intermediate', 'advance');
    }

    public function test_the_paper_seeder_fills_each_subjects_yearly_paper_without_repeats(): void
    {
        $ctx = $this->setupNeetPyqs();
        // A NEET Physics paper of 4 questions; the bank has 2 practice questions.
        config(['pyq.exams.neet.default' => ['questions' => 4, 'minutes' => 4]]);

        $this->seed(PyqPaperSeeder::class);

        $papers = fn () => Question::query()->where('subject_id', $ctx['subject']->id)->where('source', Question::SOURCE_PYQ)
            ->get()->groupBy('year');
        // 2024 had 2 → filled to 4. 2023 had 1 → 3: the bank has only 2, and a paper never repeats a question.
        $this->assertCount(4, $papers()[2024]);
        $this->assertCount(3, $papers()[2023]);
        foreach ($papers() as $paper) {
            $this->assertSame($paper->count(), $paper->pluck('text')->unique()->count());
            $this->assertTrue($paper->every(fn (Question $q) => $q->options()->count() === 4));
        }

        // Running it again adds nothing.
        $before = Question::query()->count();
        $this->seed(PyqPaperSeeder::class);
        $this->assertSame($before, Question::query()->count());
    }

    public function test_plans_expose_includes_pyq_flags(): void
    {
        $ctx = $this->setupNeetPyqs();

        $this->assertFalse($ctx['basic']->includesPyq());
        $this->assertTrue($ctx['intermediate']->includesPyq());
        $this->assertTrue($ctx['advance']->includesPyq());

        $plans = collect($this->getJson('/api/v1/plans')->assertOk()->json('data.plans'));
        $this->assertFalse($plans->firstWhere('id', (string) $ctx['basic']->id)['includesPyq']);
        $this->assertTrue($plans->firstWhere('id', (string) $ctx['intermediate']->id)['includesPyq']);
        $this->assertTrue($plans->firstWhere('id', (string) $ctx['advance']->id)['includesPyq']);
    }

    public function test_free_and_basic_users_are_blocked_from_pyq_while_intermediate_and_advance_succeed(): void
    {
        $ctx = $this->setupNeetPyqs();
        $student = User::factory()->create();
        // PYQs are shown for the course chosen in My Profile.
        $student->profile()->updateOrCreate([], ['target_exam' => 'NEET', 'active_track' => 'exam']);

        // 1. Modes endpoint lists PYQ count & qualifying years (2024 has 2 >= min 2).
        $this->actingAs($student)->getJson("/api/v1/tests/modes?subject_id={$ctx['subject']->id}")
            ->assertOk()
            ->assertJsonPath('data.pyq.available', true)
            ->assertJsonPath('data.pyq.questions', 3)
            ->assertJsonPath('data.pyq.years.0.year', 2024);

        // 2. Free test user cannot start PYQ (points to Intermediate upgrade).
        $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'entrance',
            'mode' => 'pyq',
            'exam_id' => $ctx['exam']->id,
            'subject_id' => $ctx['subject']->id,
        ])->assertStatus(402)
            ->assertJsonPath('code', 'pyq_requires_upgrade')
            ->assertJsonPath('errors.planId.0', (string) $ctx['intermediate']->id);

        // 3. Basic subscriber still cannot start PYQ, but can start a regular topic test.
        $basicSub = Subscription::query()->create([
            'user_id' => $student->id,
            'plan_id' => $ctx['basic']->id,
            'entrance_exam_id' => $ctx['exam']->id,
            'plan_name' => $ctx['basic']->name,
            'amount' => $ctx['basic']->price,
            'test_count' => $ctx['basic']->test_count,
            'includes_pyq' => false,
            'status' => Subscription::ACTIVE,
            'starts_at' => now(),
        ]);

        $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'entrance',
            'mode' => 'pyq',
            'exam_id' => $ctx['exam']->id,
            'subject_id' => $ctx['subject']->id,
        ])->assertStatus(402)->assertJsonPath('code', 'pyq_requires_upgrade');

        // Basic subscriber CAN upgrade to Intermediate via cart quote / request, but cannot re-buy Basic.
        $this->actingAs($student)->postJson('/api/v1/subscription/cart', [
            'planIds' => [$ctx['basic']->id],
        ])->assertStatus(409)->assertJsonPath('code', 'already_subscribed');

        $this->actingAs($student)->postJson('/api/v1/subscription/cart', [
            'planIds' => [$ctx['intermediate']->id],
        ])->assertOk()->assertJsonPath('data.items.0.planId', (string) $ctx['intermediate']->id);

        // 4. Create an unrelated exam's PYQ row (JEE Main) to confirm strict scoping to the student's own course.
        $otherExam = EntranceExam::query()->where('slug', 'jee-main')->firstOrFail();
        $otherSubject = Subject::query()->where('entrance_exam_id', $otherExam->id)->firstOrFail();
        $otherTopic = $otherSubject->topics()->firstOrFail();
        Question::query()->create([
            'category_id' => $otherExam->category_id,
            'entrance_exam_id' => $otherExam->id,
            'subject_id' => $otherSubject->id,
            'topic_id' => $otherTopic->id,
            'subtopic_id' => $otherTopic->defaultSubtopic()->id,
            'difficulty' => 'easy',
            'text' => 'Other exam PYQ (2024)',
            'explanation' => 'Exp',
            'marks' => 4,
            'status' => 'active',
            'source' => Question::SOURCE_PYQ,
            'year' => 2024,
        ]);

        // Free / Basic users see only their own course, locked PYQ archive (no leaked questions).
        $this->actingAs($student)->getJson("/api/v1/pyqs?subjectId={$ctx['subject']->id}&year=2024")
            ->assertOk()
            ->assertJsonCount(1, 'data.owners')
            ->assertJsonPath('data.selected.name', 'NEET')
            ->assertJsonPath('data.selected.unlocked', false)
            ->assertJsonPath('data.selected.hasBasicOnly', true)
            ->assertJsonCount(0, 'data.questions');

        // Asking for another course changes nothing: a student sees only the profile's course.
        $this->getJson("/api/v1/pyqs?category=entrance&ownerId={$otherExam->id}")->assertOk()->assertJsonPath('data.selected.name', 'NEET');

        $basicSub->update(['status' => Subscription::CANCELLED]);
        Subscription::query()->create([
            'user_id' => $student->id,
            'plan_id' => $ctx['intermediate']->id,
            'entrance_exam_id' => $ctx['exam']->id,
            'plan_name' => $ctx['intermediate']->name,
            'amount' => $ctx['intermediate']->price,
            'test_count' => $ctx['intermediate']->test_count,
            'includes_pyq' => true,
            'status' => Subscription::ACTIVE,
            'starts_at' => now(),
        ]);

        // Unlocked: Physics has papers for 2024 & 2023; asking for the 2024 paper returns it with solutions.
        $data = $this->actingAs($student)->getJson("/api/v1/pyqs?subjectId={$ctx['subject']->id}&year=2024")
            ->assertOk()
            ->assertJsonCount(1, 'data.owners')
            ->assertJsonPath('data.selected.unlocked', true)
            ->assertJsonPath('data.selectedSubjectId', (string) $ctx['subject']->id)
            ->assertJsonPath('data.selectedYear', 2024)
            ->assertJsonCount(1, 'data.selected.subjects')
            ->assertJsonPath('data.selected.subjects.0.paperQuestions', 45) // NEET Physics paper (config/pyq.php)
            ->assertJsonCount(2, 'data.selected.subjects.0.years')
            ->assertJsonCount(2, 'data.questions')
            ->json('data');
        $this->assertSame(['Physics'], array_unique(array_column($data['questions'], 'subject')));

        // Without a subject and year the page gets the papers list only, not the questions.
        $this->getJson('/api/v1/pyqs')->assertOk()->assertJsonCount(0, 'data.questions');

        // 5. A PYQ test is always one subject's paper: without a subject it is refused.
        $this->postJson('/api/v1/attempts', ['category' => 'entrance', 'mode' => 'pyq', 'year' => 2024, 'exam_id' => $ctx['exam']->id])
            ->assertStatus(422)->assertJsonValidationErrors('subject_id');

        $attempt = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'entrance',
            'mode' => 'pyq',
            'year' => 2024,
            'exam_id' => $ctx['exam']->id,
            'subject_id' => $ctx['subject']->id,
        ])->assertCreated()->json('data');

        $this->assertSame('pyq', $attempt['selection']['mode']);
        $this->assertSame('2024', $attempt['selection']['year']);
        $this->assertCount(2, $attempt['questions']);
        foreach ($attempt['questions'] as $q) {
            $this->assertStringContainsString('(2024)', $q['text']);
        }
    }
}
