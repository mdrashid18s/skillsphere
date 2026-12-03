<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Profile;
use App\Models\Test;
use App\Models\User;
use App\Services\AdaptiveEngine\AdaptiveEngineService;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OnboardingSubjectLevelTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_can_save_subject_levels_and_invalid_values_are_rejected(): void
    {
        $student = User::factory()->create(['email_verified_at' => now()]);

        $this->actingAs($student)
            ->patchJson('/api/v1/profile', [
                'subjectLevels' => ['10' => 'weak', '11' => 'average', '12' => 'expert'],
            ])
            ->assertOk()
            ->assertJsonPath('data.profile.subjectLevels.10', 'weak')
            ->assertJsonPath('data.profile.subjectLevels.11', 'average')
            ->assertJsonPath('data.profile.subjectLevels.12', 'expert');

        $this->actingAs($student)
            ->patchJson('/api/v1/profile', [
                'subjectLevels' => ['10' => 'superhero'],
            ])
            ->assertStatus(422);
    }

    public function test_adaptive_engine_shifts_difficulty_mix_by_onboarding_subject_level(): void
    {
        $this->seed(CatalogSeeder::class);
        $sub = $this->subtopicOf('ohms-law', examSlug: 'jee-main');
        $subjectId = (string) $sub->topic->subject_id;

        $test = Test::query()->forceCreate([
            'category_id' => Category::query()->value('id'),
            'entrance_exam_id' => $sub->topic->subject->entrance_exam_id,
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
            'title' => 'Subject level mix test',
            'total_questions' => 30,
            'duration_minutes' => 30,
            'marks_per_question' => 4,
            'negative_marks' => 1,
        ]);

        $engine = app(AdaptiveEngineService::class);

        $weakUser = User::factory()->create(['email_verified_at' => now()]);
        Profile::query()->create(['user_id' => $weakUser->id, 'subject_levels' => [$subjectId => 'weak']]);
        $weakMix = $engine->mixFor($test, $weakUser);

        $avgUser = User::factory()->create(['email_verified_at' => now()]);
        Profile::query()->create(['user_id' => $avgUser->id, 'subject_levels' => [$subjectId => 'average']]);
        $avgMix = $engine->mixFor($test, $avgUser);

        $expertUser = User::factory()->create(['email_verified_at' => now()]);
        Profile::query()->create(['user_id' => $expertUser->id, 'subject_levels' => [$subjectId => 'expert']]);
        $expertMix = $engine->mixFor($test, $expertUser);

        $this->assertGreaterThan($avgMix['easy'], $weakMix['easy']);
        $this->assertLessThan($avgMix['hard'], $weakMix['hard']);

        $this->assertGreaterThan($avgMix['hard'], $expertMix['hard']);
        $this->assertLessThan($avgMix['easy'], $expertMix['easy']);
    }
}
