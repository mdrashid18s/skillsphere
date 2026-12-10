<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Question;
use App\Models\QuestionReviewLog;
use App\Models\SchoolClass;
use App\Models\StudentAnswer;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A reviewer can correct or delete a question (published or not) only while it has not been used in a test. */
class ReviewerEditDeleteTest extends TestCase
{
    use RefreshDatabase;

    private User $reviewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->reviewer = User::factory()->reviewer()->create();
    }

    /** A student starts a test: every question given to them is now "used". */
    private function useSomeQuestions(): void
    {
        $sub = $this->subtopicOf('projectile-motion', 12);
        $this->actingAs($this->withPackages(User::factory()->create()))->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
        ])->assertCreated();
    }

    /** @return array<string, mixed> */
    private function payload(Question $q, string $text): array
    {
        return [
            'category' => $q->class_id ? 'class' : 'entrance', 'classId' => $q->class_id, 'examId' => $q->entrance_exam_id,
            'subjectId' => $q->subject_id, 'topicId' => $q->topic_id, 'difficulty' => $q->difficulty, 'marks' => $q->marks,
            'text' => $text, 'options' => ['A' => 'One', 'B' => 'Two', 'C' => 'Three', 'D' => 'Four'], 'correctOption' => 'C',
            'explanation' => 'Because it is three.', 'status' => 'review',
        ];
    }

    public function test_a_used_question_cannot_be_edited_or_deleted(): void
    {
        $this->useSomeQuestions();
        $used = Question::query()->findOrFail(StudentAnswer::query()->value('question_id'));

        $this->actingAs($this->reviewer)->getJson("/api/v1/admin/review/questions/{$used->id}")->assertOk()->assertJsonPath('data.usage.locked', true);
        $this->putJson("/api/v1/admin/review/questions/{$used->id}", $this->payload($used, 'Which of these numbers is three?'))
            ->assertStatus(409)->assertJsonPath('code', 'question_in_use');
        $this->deleteJson("/api/v1/admin/review/questions/{$used->id}")->assertStatus(409)->assertJsonPath('code', 'question_in_use');

        $this->assertNotSame('Which of these numbers is three?', $used->fresh()->text);
        $this->assertNotSoftDeleted($used);
    }

    public function test_an_unused_live_question_can_be_corrected_and_stays_live_then_deleted(): void
    {
        $this->useSomeQuestions();
        $live = Question::query()->where('status', Question::STATUS_ACTIVE)->whereDoesntHave('studentAnswers')->whereDoesntHave('testQuestions')->firstOrFail();

        $this->actingAs($this->reviewer)->getJson("/api/v1/admin/review/questions/{$live->id}")->assertOk()
            ->assertJsonPath('data.usage', ['papers' => 0, 'attempts' => 0, 'locked' => false]);
        $this->putJson("/api/v1/admin/review/questions/{$live->id}", $this->payload($live, 'Which of these numbers is three?'))->assertOk()
            ->assertJsonPath('data.status', Question::STATUS_ACTIVE)->assertJsonPath('data.text', 'Which of these numbers is three?')->assertJsonPath('data.correctOption', 'C');
        $this->assertFalse($live->fresh()->needs_review);

        $this->deleteJson("/api/v1/admin/review/questions/{$live->id}")->assertNoContent();
        $this->assertSoftDeleted($live);
        $this->assertSame(
            [QuestionReviewLog::ACTION_EDITED, QuestionReviewLog::ACTION_DELETED],
            QuestionReviewLog::query()->where('question_id', $live->id)->orderBy('id')->pluck('action')->all(),
        );
    }

    public function test_the_reviewer_log_shows_what_each_reviewer_changed_and_why(): void
    {
        $question = Question::query()->where('status', Question::STATUS_ACTIVE)->firstOrFail();
        $question->forceFill(['status' => Question::STATUS_REVIEW, 'needs_review' => true])->save();
        $question->options()->update(['is_correct' => false]);
        $question->options()->where('label', 'A')->update(['is_correct' => true]);
        $oldText = $question->text;
        $payload = $this->payload($question, 'Which of these numbers is three?');

        $this->actingAs($this->reviewer)->putJson("/api/v1/admin/review/questions/{$question->id}", $payload)->assertOk();
        // Saved again with nothing changed: no second entry.
        $this->putJson("/api/v1/admin/review/questions/{$question->id}", $payload)->assertOk();
        $this->postJson("/api/v1/admin/review/questions/{$question->id}/publish", ['note' => '  Checked the answer with the book.  '])->assertOk();

        // Reviewers don't see the log unless the super admin gives them that section.
        $this->getJson('/api/v1/admin/review/log')->assertForbidden();

        $log = $this->actingAs(User::factory()->superAdmin()->create())
            ->getJson("/api/v1/admin/review/log?reviewer_id={$this->reviewer->id}")->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.counts.edited', 1)
            ->assertJsonPath('meta.counts.published', 1)
            ->assertJsonPath('meta.reviewers.0.name', $this->reviewer->name)
            ->assertJsonPath('data.0.action', QuestionReviewLog::ACTION_PUBLISHED)
            ->assertJsonPath('data.0.reason', 'Checked the answer with the book.')
            ->assertJsonPath('data.1.action', QuestionReviewLog::ACTION_EDITED)
            ->assertJsonPath('data.1.reviewer.name', $this->reviewer->name)
            ->assertJsonPath('data.1.question.id', (string) $question->id)
            ->json('data.1.changes');

        $byField = collect($log)->keyBy('field');
        $this->assertSame($oldText, $byField['question']['before']['text']);
        $this->assertSame('Which of these numbers is three?', $byField['question']['after']['text']);
        $this->assertSame(['A', 'C'], [$byField['correct']['before'], $byField['correct']['after']]);
        $this->assertFalse($byField->has('subject'), 'Unchanged fields are not listed.');

        $this->getJson('/api/v1/admin/review/log?action=published')->assertOk()->assertJsonPath('meta.total', 1);
    }

    public function test_a_waiting_question_keeps_waiting_after_the_reviewer_corrects_it(): void
    {
        $writer = User::factory()->contentManager()->create();
        $waiting = Question::query()->where('status', Question::STATUS_ACTIVE)->firstOrFail();
        $waiting->forceFill(['status' => Question::STATUS_REVIEW, 'needs_review' => true])->save();

        // Only reviewers use these routes.
        $this->actingAs($writer)->putJson("/api/v1/admin/review/questions/{$waiting->id}", $this->payload($waiting, 'Which number comes after two?'))->assertForbidden();
        $this->deleteJson("/api/v1/admin/review/questions/{$waiting->id}")->assertForbidden();

        $this->actingAs($this->reviewer)->putJson("/api/v1/admin/review/questions/{$waiting->id}", $this->payload($waiting, 'Which number comes after two?'))->assertOk()
            ->assertJsonPath('data.status', Question::STATUS_REVIEW);
        $this->getJson('/api/v1/admin/review/questions?state=pending')->assertOk()->assertJsonPath('data.0.usage.locked', false);
    }
}
