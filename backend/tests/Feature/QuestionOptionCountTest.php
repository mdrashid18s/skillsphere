<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\TestAttempt;
use App\Models\User;
use App\Services\Testing\Import\ImportTemplates;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/** A question has 2 to 6 options (A–F), always the first letters with no gaps. */
class QuestionOptionCountTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        $this->admin = User::factory()->superAdmin()->create();
    }

    /**
     * @param  array<string, string>  $options
     * @return array<string, mixed>
     */
    private function payload(array $options, array $override = []): array
    {
        $sub = $this->subtopicOf('projectile-motion', 12);

        return $override + [
            'category' => 'class', 'classId' => $sub->topic->subject->class_id, 'subjectId' => $sub->topic->subject_id, 'topicId' => $sub->topic_id,
            'difficulty' => 'medium', 'text' => 'Which of these quantities is a vector?', 'options' => $options,
            'correctOption' => 'A', 'explanation' => 'Velocity has a direction.', 'marks' => 4, 'status' => 'review',
        ];
    }

    public function test_questions_are_saved_with_two_to_six_options(): void
    {
        $this->actingAs($this->admin);
        $two = $this->postJson('/api/v1/admin/questions', $this->payload(['A' => 'True', 'B' => 'False']))
            ->assertCreated()->assertJsonPath('data.options', ['A' => 'True', 'B' => 'False'])->json('data.id');
        $five = $this->postJson('/api/v1/admin/questions', $this->payload(['A' => 'Velocity', 'B' => 'Speed', 'C' => 'Mass', 'D' => 'Time', 'E' => 'Energy'], ['correctOption' => 'E']))
            ->assertCreated()->assertJsonPath('data.correctOption', 'E')->json('data.id');
        $this->assertSame(['A', 'B'], Question::query()->findOrFail($two)->optionLabels());
        $this->assertSame(['A', 'B', 'C', 'D', 'E'], Question::query()->findOrFail($five)->optionLabels());

        // Fewer options on an edit: the ones left out are removed.
        $this->putJson("/api/v1/admin/questions/{$five}", $this->payload(['A' => 'Velocity', 'B' => 'Speed', 'C' => 'Mass']))
            ->assertOk()->assertJsonPath('data.options', ['A' => 'Velocity', 'B' => 'Speed', 'C' => 'Mass']);
        $this->assertSame(['A', 'B', 'C'], Question::query()->findOrFail($five)->optionLabels());
    }

    public function test_the_options_must_be_two_to_six_in_order(): void
    {
        $this->actingAs($this->admin);
        $this->postJson('/api/v1/admin/questions', $this->payload(['A' => 'Only one']))->assertStatus(422)->assertJsonValidationErrors('options');
        $this->postJson('/api/v1/admin/questions', $this->payload(['A' => '1', 'B' => '2', 'C' => '3', 'D' => '4', 'E' => '5', 'F' => '6', 'G' => '7']))
            ->assertStatus(422)->assertJsonValidationErrors('options');
        // A gap: A, B, D.
        $this->postJson('/api/v1/admin/questions', $this->payload(['A' => 'Velocity', 'B' => 'Speed', 'D' => 'Mass']))
            ->assertStatus(422)->assertJsonPath('errors.options.0', 'The options must be A, B, C… in order, with no letter missing.');
        // The answer must be one of its options.
        $this->postJson('/api/v1/admin/questions', $this->payload(['A' => 'Velocity', 'B' => 'Speed', 'C' => 'Mass'], ['correctOption' => 'D']))
            ->assertStatus(422)->assertJsonValidationErrors('correctOption');
        $this->assertSame(0, Question::query()->count());
    }

    public function test_students_get_only_the_options_a_question_has(): void
    {
        (new SampleQuestionSeeder)->run(8);
        $sub = $this->subtopicOf('projectile-motion', 12);
        // Every question gets three options (D removed; a D answer becomes A).
        foreach (Question::query()->with('options')->get() as $q) {
            if ($q->correctLabel() === 'D') {
                $q->options()->where('label', 'A')->update(['is_correct' => true]);
            }
            $q->options()->where('label', 'D')->delete();
        }

        $student = $this->withPackages(User::factory()->create());
        $attemptId = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id, 'topic_id' => $sub->topic_id,
        ])->assertCreated()->json('data.id');

        $questions = $this->getJson("/api/v1/attempts/{$attemptId}")->assertOk()->json('data.questions');
        $this->assertNotEmpty($questions);
        foreach ($questions as $q) {
            $this->assertSame(['A', 'B', 'C'], array_column($q['options'], 'key'));
        }

        $row = TestAttempt::query()->where('public_id', $attemptId)->firstOrFail()->answers()->with('question.options')->firstOrFail();
        $this->putJson("/api/v1/attempts/{$attemptId}/answers/{$row->question_id}", ['selected_option' => 'D', 'marked_for_review' => false, 'time_spent' => 5])
            ->assertStatus(422)->assertJsonPath('code', 'invalid_option');
        $this->putJson("/api/v1/attempts/{$attemptId}/answers/{$row->question_id}", ['selected_option' => $row->displayKeyFor($row->question->correctLabel()), 'marked_for_review' => false, 'time_spent' => 5])
            ->assertOk();
        $this->assertSame(1, $this->postJson("/api/v1/attempts/{$attemptId}/submit")->assertOk()->json('data.correct'));

        // Used in a test: its number of options can't change any more (its text still can).
        $q = $row->question;
        $three = $q->options->sortBy('label')->mapWithKeys(fn ($o) => [$o->label => $o->text])->all();
        $this->actingAs($this->admin)->putJson("/api/v1/admin/questions/{$q->id}", $this->payload($three + ['D' => 'A new option'], ['text' => $q->text, 'correctOption' => $q->correctLabels()]))
            ->assertStatus(422)->assertJsonValidationErrors('options');
        $this->putJson("/api/v1/admin/questions/{$q->id}", $this->payload(['A' => 'Changed A'] + $three, ['text' => $q->text, 'correctOption' => $q->correctLabels()]))
            ->assertOk();
    }

    public function test_imports_take_two_to_six_options(): void
    {
        $templates = app(ImportTemplates::class);
        $samples = $templates->samples();
        $twoOptions = ['question' => 'Is the speed of light the same in every medium?', 'options' => ['A' => 'True', 'B' => 'False'], 'answer' => 'B'] + $samples[0];
        $sixOptions = ['question' => 'Which of these is the SI unit of force?', 'options' => ['A' => 'Newton', 'B' => 'Joule', 'C' => 'Watt', 'D' => 'Pascal', 'E' => 'Tesla', 'F' => 'Henry'], 'answer' => 'A'] + $samples[1];
        unset($twoOptions['hi'], $sixOptions['hi'], $twoOptions['image'], $sixOptions['image'], $twoOptions['equation'], $sixOptions['equation']);
        $check = fn (UploadedFile $file) => $this->actingAs($this->admin)->post('/api/v1/admin/questions/import/check', ['file' => $file], ['Accept' => 'application/json'])->assertOk()->json('data');

        foreach (['csv' => fn ($q) => $templates->csv($q, false), 'docx' => fn ($q) => $templates->docx($q, false)] as $ext => $build) {
            $file = UploadedFile::fake()->createWithContent("q.{$ext}", $build([$twoOptions, $sixOptions]));
            $this->assertTrue($check($file)['ok'], $ext);
            $this->actingAs($this->admin)->post('/api/v1/admin/questions/import', ['file' => $file], ['Accept' => 'application/json'])->assertCreated();

            // An answer that isn't one of the options.
            $wrong = UploadedFile::fake()->createWithContent("w.{$ext}", $build([['answer' => 'C'] + $twoOptions]));
            $this->assertSame('Correct answer', $check($wrong)['errors'][0]['field'], $ext);
        }

        $this->assertEqualsCanonicalizing([['A', 'B'], ['A', 'B', 'C', 'D', 'E', 'F'], ['A', 'B'], ['A', 'B', 'C', 'D', 'E', 'F']], Question::query()->with('options')->get()->map->optionLabels()->all());
    }
}
