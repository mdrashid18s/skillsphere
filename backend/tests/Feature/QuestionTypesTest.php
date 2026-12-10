<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\SchoolClass;
use App\Models\StudentAnswer;
use App\Models\TestAttempt;
use App\Models\User;
use App\Services\Scoring\AnswerMarker;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Question types: single correct and multiple correct, and how multiple-correct answers are marked. */
class QuestionTypesTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        $this->admin = User::factory()->superAdmin()->create();
    }

    /** @return array<string, mixed> */
    private function questionPayload(array $override = []): array
    {
        $sub = $this->subtopicOf('projectile-motion', 12);

        return $override + [
            'category' => 'class', 'classId' => $sub->topic->subject->class_id, 'subjectId' => $sub->topic->subject_id, 'topicId' => $sub->topic_id, 'subtopicId' => $sub->id,
            'difficulty' => 'medium', 'text' => 'Which of these quantities are vectors?', 'options' => ['A' => 'Velocity', 'B' => 'Speed', 'C' => 'Force', 'D' => 'Mass'],
            'correctOption' => 'B', 'explanation' => 'Velocity and force have a direction.', 'marks' => 4, 'status' => 'review',
        ];
    }

    public function test_the_table_has_both_types(): void
    {
        $this->assertSame([QuestionType::SINGLE, QuestionType::MULTIPLE], QuestionType::ordered()->pluck('key')->all());
        $this->assertSame('Multiple choice – single correct', QuestionType::findByKey(QuestionType::SINGLE)->name);
        $multiple = QuestionType::findByKey(QuestionType::MULTIPLE);
        $this->assertSame('Multiple choice – multiple correct', $multiple->name);
        $this->assertTrue($multiple->isMultiple());
        $this->assertSame(QuestionType::SCHEME_PARTIAL, $multiple->marking_scheme);
    }

    public function test_each_marking_scheme(): void
    {
        $marker = new AnswerMarker;
        $mark = fn (?string $picked, string $scheme) => [$marker->mark($picked, 'AC', $scheme, 4, 1)['result'], $marker->mark($picked, 'AC', $scheme, 4, 1)['score']];

        $this->assertSame(['correct', 4], $mark('CA', QuestionType::SCHEME_PARTIAL));
        $this->assertSame(['partial', 1], $mark('A', QuestionType::SCHEME_PARTIAL));
        $this->assertSame(['incorrect', -1], $mark('AB', QuestionType::SCHEME_PARTIAL));
        $this->assertSame(['unattempted', 0], $mark(null, QuestionType::SCHEME_PARTIAL));

        $this->assertSame(['correct', 4], $mark('AC', QuestionType::SCHEME_ALL_OR_NOTHING));
        $this->assertSame(['incorrect', -1], $mark('A', QuestionType::SCHEME_ALL_OR_NOTHING));

        $this->assertSame(['correct', 4], $mark('AC', QuestionType::SCHEME_ALL_OR_NOTHING_NO_NEGATIVE));
        $this->assertSame(['incorrect', 0], $mark('ABC', QuestionType::SCHEME_ALL_OR_NOTHING_NO_NEGATIVE));

        // Partly right never reaches full marks: three of four right options on a 3-mark question = 2.
        $this->assertSame(2, $marker->mark('ABC', 'ABCD', QuestionType::SCHEME_PARTIAL, 3, 1)['score']);
    }

    public function test_a_multiple_correct_question_is_saved_with_every_correct_option(): void
    {
        $data = $this->actingAs($this->admin)->postJson('/api/v1/admin/questions', $this->questionPayload(['type' => QuestionType::MULTIPLE, 'correctOption' => 'CA']))
            ->assertCreated()
            ->assertJsonPath('data.type', QuestionType::MULTIPLE)
            ->assertJsonPath('data.multiple', true)
            ->assertJsonPath('data.correctOption', 'AC')
            ->json('data');

        $question = Question::query()->with('options')->findOrFail($data['id']);
        $this->assertSame(['A', 'C'], $question->options->where('is_correct', true)->pluck('label')->values()->all());
        $this->getJson('/api/v1/admin/questions?type=multiple_correct')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/questions?type=single_correct')->assertOk()->assertJsonPath('meta.total', 0);

        // Without a type the question is single correct.
        $this->postJson('/api/v1/admin/questions', $this->questionPayload(['text' => 'Which one of these is a vector quantity?']))
            ->assertCreated()->assertJsonPath('data.type', QuestionType::SINGLE)->assertJsonPath('data.multiple', false);
    }

    public function test_the_number_of_correct_options_must_fit_the_type(): void
    {
        $this->actingAs($this->admin);
        $this->postJson('/api/v1/admin/questions', $this->questionPayload(['correctOption' => 'AC']))->assertStatus(422)->assertJsonValidationErrors('correctOption');
        $this->postJson('/api/v1/admin/questions', $this->questionPayload(['type' => QuestionType::MULTIPLE, 'correctOption' => 'A']))->assertStatus(422)->assertJsonValidationErrors('correctOption');
        $this->postJson('/api/v1/admin/questions', $this->questionPayload(['type' => QuestionType::MULTIPLE, 'correctOption' => 'AA']))->assertStatus(422)->assertJsonValidationErrors('correctOption');
        $this->postJson('/api/v1/admin/questions', $this->questionPayload(['type' => 'true_false']))->assertStatus(422)->assertJsonValidationErrors('type');

        // A switched-off type takes no new questions.
        QuestionType::query()->where('key', QuestionType::MULTIPLE)->update(['is_active' => false]);
        QuestionType::forgetCache();
        $this->postJson('/api/v1/admin/questions', $this->questionPayload(['type' => QuestionType::MULTIPLE, 'correctOption' => 'AC']))->assertStatus(422);
    }

    /**
     * Starts a test and turns its first four questions into multiple-correct ones with A and C right.
     *
     * @return array{0: string, 1: Collection<int, StudentAnswer>}
     */
    private function startWithMultipleCorrect(User $student): array
    {
        $sub = $this->subtopicOf('projectile-motion', 12);
        $attemptId = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id, 'topic_id' => $sub->topic_id,
        ])->assertCreated()->json('data.id');

        $rows = TestAttempt::query()->where('public_id', $attemptId)->firstOrFail()->answers()->with('question.options')->get();
        foreach ($rows->take(4) as $row) {
            $row->question->update(['question_type_id' => QuestionType::idFor(QuestionType::MULTIPLE)]);
            foreach ($row->question->options as $option) {
                $option->update(['is_correct' => in_array($option->label, ['A', 'C'], true)]);
            }
        }

        return [$attemptId, $rows];
    }

    private function answer(string $attemptId, StudentAnswer $row, ?string $keys): TestResponse
    {
        return $this->putJson("/api/v1/attempts/{$attemptId}/answers/{$row->question_id}", ['selected_option' => $keys, 'marked_for_review' => false, 'time_spent' => 20]);
    }

    public function test_multiple_correct_answers_are_saved_and_marked_with_partial_marks(): void
    {
        (new SampleQuestionSeeder)->run(8);
        $student = $this->withPackages(User::factory()->create());
        [$attemptId, $rows] = $this->startWithMultipleCorrect($student);

        $attempt = $this->getJson("/api/v1/attempts/{$attemptId}")->assertOk()->json('data');
        $byId = collect($attempt['questions'])->keyBy('id');
        $this->assertTrue($byId[(string) $rows[0]->question_id]['multiple']);
        $this->assertFalse($byId[(string) $rows[5]->question_id]['multiple']);

        // Keys as the student sees them (options are shuffled), sent in any order.
        $this->answer($attemptId, $rows[0], strrev((string) $rows[0]->displayKeyFor('AC')))->assertOk();   // all right: +4
        $this->answer($attemptId, $rows[1], $rows[1]->displayKeyFor('A'))->assertOk();                        // one right, none wrong: +1
        $this->answer($attemptId, $rows[2], $rows[2]->displayKeyFor('AB'))->assertOk();                       // one wrong: −1
        $this->answer($attemptId, $rows[4], $rows[4]->displayKeyFor($rows[4]->question->correctLabel()))->assertOk(); // single, right: +4
        // A single-correct question takes one option only.
        $this->answer($attemptId, $rows[5], 'AB')->assertStatus(422)->assertJsonPath('code', 'single_answer');

        $restored = collect($this->getJson("/api/v1/attempts/{$attemptId}")->json('data.answers'))->keyBy('questionId');
        $this->assertSame($rows[0]->displayKeyFor('AC'), $restored[(string) $rows[0]->question_id]['selected']);

        $result = $this->postJson("/api/v1/attempts/{$attemptId}/submit")->assertOk()->json('data');
        $this->assertSame(2, $result['correct']);
        $this->assertSame(1, $result['partial']);
        $this->assertSame(2, $result['incorrect']);
        $this->assertSame(4 + 1 - 1 + 4, $result['score']);
        // The result cards show the marks each group really earned (not an assumed +4 / −1).
        $this->assertSame(['perQuestion' => 4, 'negative' => 1, 'fromCorrect' => 8, 'fromWrong' => -1, 'fromPartial' => 1], $result['marks']);

        $review = collect($this->getJson("/api/v1/results/{$attemptId}/review")->assertOk()->json('data'))->keyBy('id');
        $first = $review[(string) $rows[1]->question_id];
        $this->assertTrue($first['multiple']);
        $this->assertSame($rows[1]->displayKeyFor('AC'), $first['correctOption']);
        $this->assertSame(1, $first['score']);
    }

    public function test_the_marking_scheme_chosen_in_settings_is_used(): void
    {
        (new SampleQuestionSeeder)->run(8);
        $this->actingAs($this->admin)->putJson('/api/v1/admin/question-types/multiple_correct', ['markingScheme' => QuestionType::SCHEME_ALL_OR_NOTHING_NO_NEGATIVE])->assertOk();

        $student = $this->withPackages(User::factory()->create());
        [$attemptId, $rows] = $this->startWithMultipleCorrect($student);
        $this->answer($attemptId, $rows[0], $rows[0]->displayKeyFor('AC'))->assertOk();  // +4
        $this->answer($attemptId, $rows[1], $rows[1]->displayKeyFor('A'))->assertOk();   // 0: not all of them
        $this->answer($attemptId, $rows[2], $rows[2]->displayKeyFor('AB'))->assertOk();  // 0: no minus

        $result = $this->postJson("/api/v1/attempts/{$attemptId}/submit")->assertOk()->json('data');
        $this->assertSame(4, $result['score']);
        $this->assertSame(0, $result['partial']);
    }

    public function test_settings_list_and_change_the_types(): void
    {
        $this->actingAs($this->admin)->getJson('/api/v1/admin/question-types')->assertOk()
            ->assertJsonPath('data.0.value', QuestionType::SINGLE)
            ->assertJsonPath('data.1.value', QuestionType::MULTIPLE)
            ->assertJsonPath('data.1.markingScheme', QuestionType::SCHEME_PARTIAL)
            ->assertJsonPath('data.1.questions', 0);

        $this->putJson('/api/v1/admin/question-types/multiple_correct', ['markingScheme' => QuestionType::SCHEME_ALL_OR_NOTHING, 'description' => 'JEE Advanced style'])
            ->assertOk()->assertJsonPath('data.markingScheme', QuestionType::SCHEME_ALL_OR_NOTHING)->assertJsonPath('data.description', 'JEE Advanced style');
        $this->putJson('/api/v1/admin/question-types/multiple_correct', ['markingScheme' => 'half_marks'])->assertStatus(422);
        $this->putJson('/api/v1/admin/question-types/single_correct', ['markingScheme' => QuestionType::SCHEME_PARTIAL])->assertStatus(422);
        $this->putJson('/api/v1/admin/question-types/single_correct', ['active' => false])->assertStatus(422)->assertJsonPath('code', 'type_required');
        $this->putJson('/api/v1/admin/question-types/multiple_correct', ['active' => false])->assertOk()->assertJsonPath('data.active', false);

        // A content manager may read the types (for the question editor) but not change them.
        $member = User::factory()->contentManager()->create();
        $this->actingAs($member)->getJson('/api/v1/admin/question-types')->assertOk();
        $this->putJson('/api/v1/admin/question-types/multiple_correct', ['active' => true])->assertForbidden();
        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/question-types')->assertForbidden();
    }
}
