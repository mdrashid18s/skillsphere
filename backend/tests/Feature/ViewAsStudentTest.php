<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Admin → Students → a student: the student's tests, rank, free tests and plans through the student API, read-only. */
class ViewAsStudentTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, string> */
    private function viewAs(User $student): array
    {
        return ['X-View-As-Student' => (string) $student->id];
    }

    /** A submitted test of the subject's course. */
    private function attempt(User $student, Subject $subject, string $title): void
    {
        $topic = $subject->topics()->firstOrFail();
        $test = Test::query()->create([
            'subject_id' => $subject->id, 'mode' => Test::MODE_PRACTICE, 'level' => 'easy',
            'entrance_exam_id' => $subject->entrance_exam_id, 'class_id' => $subject->class_id,
            'category_id' => $subject->entranceExam?->category_id ?? $subject->schoolClass?->category_id,
            'topic_id' => $topic->id, 'subtopic_id' => $topic->subtopics()->value('id'), 'scope_key' => 'v:'.Str::random(8),
            'title' => $title, 'total_questions' => 25, 'duration_minutes' => 30, 'marks_per_question' => 4, 'negative_marks' => 1,
        ]);
        TestAttempt::query()->create([
            'public_id' => (string) Str::uuid(), 'test_id' => $test->id, 'user_id' => $student->id, 'status' => TestAttempt::SUBMITTED,
            'started_at' => now()->subHour(), 'expires_at' => now()->subMinutes(30), 'submitted_at' => now()->subMinutes(31),
            'difficulty_mix' => ['easy' => 1], 'engine_strategy' => 'test',
        ]);
    }

    public function test_an_admin_reads_the_student_api_as_the_student(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
        // Even an unverified student can be looked at (the admin is the one signed in).
        $student = User::factory()->unverified()->create(['email' => 'kid@example.com']);

        $this->actingAs($admin)->getJson('/api/v1/auth/me', $this->viewAs($student))
            ->assertOk()->assertJsonPath('data.user.email', 'kid@example.com');
        $this->getJson('/api/v1/attempts', $this->viewAs($student))->assertOk();
        $this->getJson('/api/v1/subscription', $this->viewAs($student))->assertOk()->assertJsonPath('data.freeUsed', 0);
        $this->getJson('/api/v1/leaderboard/overall', $this->viewAs($student))->assertOk();

        // Without the header the admin is themself.
        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.user.email', $admin->email);
    }

    public function test_the_admin_sees_the_tests_of_every_course(): void
    {
        $this->seed(CatalogSeeder::class);
        $exam = EntranceExam::query()->where('slug', 'jee-main')->firstOrFail();
        $class = SchoolClass::query()->orderBy('level')->firstOrFail();
        $student = User::factory()->create();
        $student->profile()->updateOrCreate([], ['target_exam' => $exam->short_name]);
        $this->attempt($student, Subject::query()->where('entrance_exam_id', $exam->id)->whereHas('topics')->firstOrFail(), 'Exam test');
        $this->attempt($student, Subject::query()->where('class_id', $class->id)->whereHas('topics')->firstOrFail(), 'Class test');

        // The student sees the course they study now; the admin sees both.
        $this->actingAs($student)->getJson('/api/v1/attempts')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Exam test');
        $admin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
        $this->actingAs($admin)->getJson('/api/v1/attempts', $this->viewAs($student))->assertOk()->assertJsonCount(2, 'data')
            // Free tests carry no plan (the admin page groups tests by the plan they were taken on).
            ->assertJsonPath('data.0.subscriptionId', null);
    }

    public function test_the_view_is_read_only_and_only_for_its_routes(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
        $student = User::factory()->create();

        $this->actingAs($admin)->postJson('/api/v1/attempts', [], $this->viewAs($student))
            ->assertForbidden()->assertJsonPath('code', 'view_only');
        // Other routes ignore the header: they run as the admin.
        $this->getJson('/api/v1/admin/students', $this->viewAs($student))->assertOk();
    }

    public function test_test_logs_open_the_result_of_a_students_test(): void
    {
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $student = $this->withPackages(User::factory()->create());
        $sub = $this->subtopicOf('projectile-motion', 12);
        $attemptId = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ])->assertCreated()->json('data.id');
        $this->postJson("/api/v1/attempts/{$attemptId}/submit")->assertOk();

        $admin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
        $this->actingAs($admin)->getJson("/api/v1/results/{$attemptId}", $this->viewAs($student))
            ->assertOk()->assertJsonPath('data.attemptId', $attemptId);
        // The question paper with the student's answers.
        $this->getJson("/api/v1/results/{$attemptId}/review", $this->viewAs($student))
            ->assertOk()->assertJsonStructure(['data' => [['id', 'number', 'correctOption', 'selected']]]);

        // Read as another student, the test isn't theirs.
        $this->getJson("/api/v1/results/{$attemptId}", $this->viewAs(User::factory()->create()))->assertNotFound();
        $this->getJson("/api/v1/results/{$attemptId}/review", $this->viewAs(User::factory()->create()))->assertNotFound();
        // Without access to students, test logs or results there's no reading as the student.
        $contentManager = User::factory()->create(['role' => User::ROLE_CONTENT_MANAGER]);
        $this->actingAs($contentManager)->getJson("/api/v1/results/{$attemptId}", $this->viewAs($student))->assertForbidden();
        $this->actingAs($contentManager)->getJson("/api/v1/results/{$attemptId}/review", $this->viewAs($student))->assertForbidden();
    }

    public function test_only_people_who_manage_students_can_view_as_a_student(): void
    {
        $student = User::factory()->create();
        $other = User::factory()->create();
        $contentManager = User::factory()->create(['role' => User::ROLE_CONTENT_MANAGER]);

        $this->actingAs($other)->getJson('/api/v1/auth/me', $this->viewAs($student))->assertForbidden();
        $this->actingAs($contentManager)->getJson('/api/v1/attempts', $this->viewAs($student))->assertForbidden();

        // Only students can be viewed.
        $admin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
        $this->actingAs($admin)->getJson('/api/v1/auth/me', $this->viewAs($contentManager))->assertNotFound();
    }
}
