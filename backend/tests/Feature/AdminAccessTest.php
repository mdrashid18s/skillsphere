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
            'status' => 'review',
        ])->assertCreated()->json('data');

        $this->assertSame('A', $created['correctOption']);
        $this->getJson('/api/v1/admin/questions')->assertOk()->assertJsonPath('meta.total', 1);
        $this->deleteJson("/api/v1/admin/questions/{$created['id']}")->assertNoContent();
    }

    public function test_courses_list_each_student_under_their_own_course(): void
    {
        $this->seed(CatalogSeeder::class);
        $admin = User::factory()->superAdmin()->create();
        $classStudent = User::factory()->create(['name' => 'Asha']);
        $classStudent->profile()->create(['current_class' => 10]);
        $examStudent = User::factory()->create(['name' => 'Ravi']);
        $examStudent->profile()->create(['target_exam' => 'NEET']);
        User::factory()->create(['name' => 'Nobody']);
        User::factory()->unverified()->create(['name' => 'Unverified']);

        $courses = collect($this->actingAs($admin)->getJson('/api/v1/admin/courses')->assertOk()->json('data'));
        $names = fn (string $course) => collect($courses->firstWhere('name', $course)['students'])->pluck('name')->all();

        $this->assertSame(['Asha'], $names('Class 10'));
        $this->assertSame(['Ravi'], $names('NEET'));
        $this->assertSame(['Nobody'], $names('No course yet'));
        $this->assertSame([], $names('Class 9'));
        $asha = $courses->firstWhere('name', 'Class 10')['students'][0];
        $this->assertSame((string) $classStudent->id, $asha['id']);
        $this->assertSame(0, $asha['testsTaken']);
        $this->assertNull($asha['overallPercent']);

        $this->actingAs($classStudent)->getJson('/api/v1/admin/courses')->assertForbidden();
    }

    public function test_the_skill_score_settings_page_is_gone(): void
    {
        $this->actingAs(User::factory()->superAdmin()->create())->getJson('/api/v1/admin/skill-config')->assertNotFound();
    }

    public function test_analytics_returns_plain_arrays_from_serialized_database_cache(): void
    {
        config(['cache.default' => 'database']);
        $admin = User::factory()->superAdmin()->create();

        $first = $this->actingAs($admin)->getJson('/api/v1/admin/analytics')->assertOk()->json('data');
        $second = $this->actingAs($admin)->getJson('/api/v1/admin/analytics')->assertOk()->json('data');

        $this->assertSame($first, $second);
        $this->assertIsList($second['attemptsByDay']);
        $this->assertIsList($second['subjectAccuracy']);
        $this->assertIsArray($second['difficultyMix']);
        $this->assertIsList($second['questionBreakdown']['topSubjects']);
    }
}
