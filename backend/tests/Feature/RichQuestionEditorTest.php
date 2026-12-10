<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subtopic;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** The full-page question editor saves rich text (formatting, maths, images); it is cleaned and shown to students. */
class RichQuestionEditorTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Subtopic $subtopic;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->admin = User::factory()->superAdmin()->create();
        $this->subtopic = $this->subtopicOf('projectile-motion', 12);
    }

    private function upload(string $name = 'figure.png'): string
    {
        return $this->actingAs($this->admin)
            ->post('/api/v1/admin/questions/media', ['image' => UploadedFile::fake()->image($name, 400, 300)])
            ->assertCreated()->json('data.url');
    }

    /** @return array<string, mixed> */
    private function payload(array $override = []): array
    {
        return $override + [
            'category' => 'class', 'classId' => SchoolClass::query()->where('level', 12)->value('id'), 'examId' => null,
            'subjectId' => $this->subtopic->topic->subject_id, 'topicId' => $this->subtopic->topic_id,
            'difficulty' => 'medium', 'marks' => 4, 'status' => 'review', 'correctOption' => 'B',
            'textHtml' => '<p>A ball is thrown at <span data-type="math" data-latex="45^\circ" data-display="false"></span>. Find its <strong>range</strong>.</p>',
            'optionsHtml' => ['A' => '<p>10 m</p>', 'B' => '<p>20 m</p>', 'C' => '<p>30 m</p>', 'D' => '<p>40 m</p>'],
            'explanationHtml' => null,
        ];
    }

    public function test_images_for_the_editor_are_uploaded_to_question_storage(): void
    {
        $url = $this->upload();

        $this->assertStringContainsString('/storage/questions/inline/', $url);
        Storage::disk('public')->assertExists('questions/inline/'.basename($url));
        $this->postJson('/api/v1/admin/questions/media', ['image' => UploadedFile::fake()->create('notes.pdf', 10, 'application/pdf')])
            ->assertStatus(422)->assertJsonValidationErrors('image');
        $this->actingAs(User::factory()->create())
            ->postJson('/api/v1/admin/questions/media', ['image' => UploadedFile::fake()->image('x.png')])->assertForbidden();
    }

    public function test_rich_text_is_cleaned_and_the_plain_text_is_filled_from_it(): void
    {
        $figure = $this->upload();
        $html = '<p style="text-align: center; color: red" onclick="steal()">Look at the <em>figure</em><script>alert(1)</script></p>'
            .'<p><img src="'.$figure.'" width="320" data-align="center" onerror="alert(1)"><img src="https://evil.test/x.png"></p>'
            .'<p><a href="javascript:alert(1)">bad link</a> <a href="https://ncert.nic.in">NCERT</a> x<sup>2</sup></p>';

        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/questions', $this->payload([
            'textHtml' => $html,
            'explanationHtml' => '<p>Range is <span data-type="math" data-latex="\frac{u^2}{g}" data-display="true"></span></p>',
        ]))->assertCreated()->json('data.id');

        $q = Question::query()->with('options')->findOrFail($id);
        $this->assertStringNotContainsString('script', $q->text_html);
        $this->assertStringNotContainsString('onerror', $q->text_html);
        $this->assertStringNotContainsString('onclick', $q->text_html);
        $this->assertStringNotContainsString('evil.test', $q->text_html);
        $this->assertStringNotContainsString('javascript:', $q->text_html);
        $this->assertStringNotContainsString('color', $q->text_html);
        $this->assertStringContainsString('style="text-align: center;"', $q->text_html);
        $this->assertStringContainsString('src="'.$figure.'" width="320" data-align="center"', $q->text_html);
        $this->assertStringContainsString('<a href="https://ncert.nic.in" target="_blank" rel="noopener noreferrer nofollow">', $q->text_html);
        $this->assertSame("Look at the figure\n\nbad link NCERT x2", $q->text);
        $this->assertSame('Range is $$\frac{u^2}{g}$$', $q->explanation);
        $this->assertSame('20 m', $q->options->firstWhere('label', 'B')->text);
        $this->assertSame('<p>20 m</p>', $q->options->firstWhere('label', 'B')->text_html);

        $this->getJson("/api/v1/admin/questions?id={$id}")->assertOk()
            ->assertJsonPath('data.0.textHtml', $q->text_html)
            ->assertJsonPath('data.0.optionsHtml.B', '<p>20 m</p>')
            ->assertJsonPath('data.0.explanationHtml', $q->explanation_html);
    }

    public function test_images_can_stand_in_for_text_but_something_is_always_needed(): void
    {
        $figure = $this->upload();
        $this->actingAs($this->admin);

        // A short question is fine when it has a picture; options can be pictures only.
        $id = $this->postJson('/api/v1/admin/questions', $this->payload([
            'textHtml' => '<p>Name X.</p><img src="'.$figure.'">',
            'optionsHtml' => ['A' => '<p><img src="'.$this->upload('a.png').'"></p>', 'B' => '<p>Root</p>', 'C' => '<p>Stem</p>', 'D' => '<p>Leaf</p>'],
        ]))->assertCreated()->json('data.id');
        $this->assertSame('', Question::query()->findOrFail($id)->options()->where('label', 'A')->value('text'));

        // Without one, the usual minimum applies and an empty option is refused.
        $this->postJson('/api/v1/admin/questions', $this->payload(['textHtml' => '<p>Name X.</p>']))
            ->assertStatus(422)->assertJsonValidationErrors('text');
        $this->postJson('/api/v1/admin/questions', $this->payload(['optionsHtml' => ['A' => '<p> </p>', 'B' => '<p>1</p>', 'C' => '<p>2</p>', 'D' => '<p>3</p>']]))
            ->assertStatus(422)->assertJsonValidationErrors('options.A');
        $this->postJson('/api/v1/admin/questions', $this->payload(['optionsHtml' => ['A' => '<p>Same</p>', 'B' => '<p><b>same</b></p>', 'C' => '<p>2</p>', 'D' => '<p>3</p>']]))
            ->assertStatus(422)->assertJsonValidationErrors('options');
    }

    public function test_saving_from_the_editor_moves_an_old_separate_image_into_the_text(): void
    {
        $question = Question::query()->where('subtopic_id', $this->subtopic->id)->firstOrFail();
        $this->actingAs($this->admin)->post("/api/v1/admin/questions/{$question->id}/image", ['image' => UploadedFile::fake()->image('old.png')])->assertOk();
        $old = $question->fresh()->imageUrl();

        // The editor loads the old picture into the text and saves it from there.
        $this->putJson("/api/v1/admin/questions/{$question->id}", $this->payload(['textHtml' => '<p>Which path does the ball take?</p><img src="'.$old.'">']))->assertOk()
            ->assertJsonPath('data.imageUrl', null);

        $this->assertNull($question->fresh()->image_path);
        $this->assertStringContainsString($old, $question->fresh()->text_html);
        Storage::disk('public')->assertExists('questions/'.basename($old));
    }

    public function test_students_get_the_rich_text_in_the_test_and_the_review(): void
    {
        $student = $this->withPackages(User::factory()->create());
        $attempt = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'board_id' => Board::query()->value('id'),
            'subject_id' => $this->subtopic->topic->subject_id, 'topic_id' => $this->subtopic->topic_id, 'subtopic_id' => $this->subtopic->id,
        ])->assertCreated()->json('data');
        $id = $attempt['questions'][0]['id'];

        // The question in the paper is rewritten in the editor.
        $this->actingAs($this->admin)->putJson("/api/v1/admin/questions/{$id}", $this->payload([
            'explanationHtml' => '<p>Use <strong>R = u²/g</strong>.</p>',
        ]))->assertOk();

        $shown = collect($this->actingAs($student)->getJson("/api/v1/attempts/{$attempt['id']}")->assertOk()->json('data.questions'))->firstWhere('id', $id);
        $this->assertStringContainsString('data-type="math"', $shown['textHtml']);
        $this->assertContains('<p>20 m</p>', array_column($shown['options'], 'html'));
        $this->assertArrayNotHasKey('explanationHtml', $shown);

        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk();
        $review = collect($this->getJson("/api/v1/results/{$attempt['id']}/review")->assertOk()->json('data'))->firstWhere('id', $id);
        $this->assertSame('<p>Use <strong>R = u²/g</strong>.</p>', $review['explanationHtml']);
    }
}
