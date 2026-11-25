<?php

namespace Tests\Feature;

use App\Models\EntranceExam;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_students_are_forbidden_from_admin_endpoints(): void
    {
        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/students')->assertForbidden()->assertJsonPath('code', 'forbidden');
    }

    public function test_content_manager_can_manage_questions_but_not_students(): void
    {
        $this->seed(CatalogSeeder::class);
        $cm = User::factory()->create(['role' => User::ROLE_CONTENT_MANAGER]);
        $sub = $this->subtopicOf('ohms-law', examSlug: 'jee-main');

        $this->actingAs($cm)->getJson('/api/v1/admin/students')->assertForbidden();
        $created = $this->postJson('/api/v1/admin/questions', [
            'category' => 'entrance',
            'examId' => EntranceExam::query()->where('slug', 'jee-main')->value('id'),
            'subjectId' => $sub->topic->subject_id,
            'topicId' => $sub->topic_id,
            'subtopicId' => $sub->id,
            'difficulty' => 'easy',
            'text' => 'A 2 A current flows through 5 Ω. Voltage?',
            'options' => ['A' => '10 V', 'B' => '2.5 V', 'C' => '7 V', 'D' => '3 V'],
            'correctOption' => 'A',
            'explanation' => 'V = IR = 10 V.',
            'marks' => 4,
            'status' => 'active',
        ])->assertCreated()->json('data');

        $this->assertSame('A', $created['correctOption']);
        $this->getJson('/api/v1/admin/questions')->assertOk()->assertJsonPath('meta.total', 1);
        $this->deleteJson("/api/v1/admin/questions/{$created['id']}")->assertNoContent();
    }

    public function test_skill_weights_must_sum_to_one(): void
    {
        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->putJson('/api/v1/admin/skill-config', ['accuracy' => 0.5, 'difficulty' => 0.5, 'consistency' => 0.5, 'speed' => 0])->assertStatus(422);
        $this->putJson('/api/v1/admin/skill-config', ['accuracy' => 0.4, 'difficulty' => 0.4, 'consistency' => 0.1, 'speed' => 0.1])->assertOk()->assertJsonPath('data.accuracy', 0.4);
    }
}
