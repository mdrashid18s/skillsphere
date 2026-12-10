<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subtopic;
use App\Models\TestAttempt;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Questions and their answer options can carry images; students see them in the test and the review. */
class QuestionImagesTest extends TestCase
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

    /** @return array<string, mixed> */
    private function payload(array $override = []): array
    {
        return $override + [
            'category' => 'class', 'classId' => SchoolClass::query()->where('level', 12)->value('id'), 'examId' => null,
            'subjectId' => $this->subtopic->topic->subject_id, 'topicId' => $this->subtopic->topic_id, 'subtopicId' => $this->subtopic->id,
            'difficulty' => 'easy', 'text' => 'Which graph shows the path of a projectile?', 'options' => ['A' => '', 'B' => '', 'C' => '', 'D' => ''],
            'correctOption' => 'B', 'explanation' => 'A projectile follows a parabola.', 'marks' => 4, 'status' => 'draft',
        ];
    }

    public function test_options_can_be_images_instead_of_text(): void
    {
        // Without the "options have images" tick, every option needs text.
        $this->actingAs($this->admin)->postJson('/api/v1/admin/questions', $this->payload())->assertStatus(422);

        $id = $this->postJson('/api/v1/admin/questions', $this->payload(['optionImages' => true]))->assertCreated()->json('data.id');

        foreach (['A', 'B', 'C', 'D'] as $label) {
            $this->post("/api/v1/admin/questions/{$id}/options/{$label}/image", ['image' => UploadedFile::fake()->image("{$label}.png", 300, 200)])->assertOk();
        }
        $this->post("/api/v1/admin/questions/{$id}/image", ['image' => UploadedFile::fake()->image('q.png', 600, 400)])->assertOk();

        $data = $this->getJson("/api/v1/admin/questions?id={$id}")->assertOk()->json('data.0');
        $this->assertNotNull($data['imageUrl']);
        $this->assertCount(4, array_filter($data['optionImages']));
        $path = Question::query()->find($id)->options()->where('label', 'A')->value('image_path');
        Storage::disk('public')->assertExists($path);

        // Removing one option's image deletes the file.
        $this->deleteJson("/api/v1/admin/questions/{$id}/options/A/image")->assertOk()->assertJsonPath('data.optionImages.A', null);
        Storage::disk('public')->assertMissing($path);

        // Written options must still be different from each other.
        $this->putJson("/api/v1/admin/questions/{$id}", $this->payload(['optionImages' => true, 'options' => ['A' => 'Line', 'B' => 'line', 'C' => '', 'D' => '']]))
            ->assertStatus(422)->assertJsonValidationErrors('options');
    }

    public function test_students_see_option_images_in_the_test_and_the_review(): void
    {
        $question = Question::query()->where('subtopic_id', $this->subtopic->id)->where('status', 'active')->firstOrFail();
        $this->actingAs($this->admin)->post("/api/v1/admin/questions/{$question->id}/options/C/image", ['image' => UploadedFile::fake()->image('c.png')])->assertOk();

        $student = $this->withPackages(User::factory()->create());
        $attempt = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'board_id' => Board::query()->value('id'),
            'subject_id' => $this->subtopic->topic->subject_id, 'topic_id' => $this->subtopic->topic_id, 'subtopic_id' => $this->subtopic->id,
        ])->assertCreated()->json('data');

        $shown = collect($attempt['questions'])->firstWhere('id', (string) $question->id);
        $this->assertNotNull($shown, 'the question with the image is in the paper');
        $this->assertCount(1, array_filter(array_column($shown['options'], 'imageUrl')));

        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk();
        $review = collect($this->getJson("/api/v1/results/{$attempt['id']}/review")->assertOk()->json('data'))->firstWhere('id', (string) $question->id);
        $this->assertCount(1, array_filter(array_column($review['options'], 'imageUrl')));
        $this->assertNotNull(TestAttempt::query()->where('public_id', $attempt['id'])->value('submitted_at'));
    }
}
