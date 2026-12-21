<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\ContactMessage;
use App\Models\SchoolClass;
use App\Models\StaffRole;
use App\Models\SupportTicket;
use App\Models\User;
use App\Support\IdCipher;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminOverviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_super_admin_sees_todays_figures_the_waiting_work_and_the_latest_messages(): void
    {
        $admin = User::factory()->superAdmin()->create();
        $student = User::factory()->create(['name' => 'Asha Verma']);
        User::factory()->create(['created_at' => now()->subDays(3)]);
        User::factory()->unverified()->create();
        SupportTicket::factory()->for($student)->create(['status' => SupportTicket::OPEN, 'subject' => 'Result not showing', 'last_activity_at' => now()->subHour()]);
        SupportTicket::factory()->for($student)->create(['status' => SupportTicket::ANSWERED, 'last_activity_at' => now()->subDays(2)]);
        ContactMessage::factory()->create(['status' => 'new', 'name' => 'Ravi Kumar', 'created_at' => now()->subMinutes(5)]);
        ContactMessage::factory()->create(['status' => 'replied', 'created_at' => now()->subDays(3)]);

        $this->actingAs($admin)->getJson('/api/v1/admin/overview')
            ->assertOk()
            ->assertJsonPath('data.today.newStudents', 1)
            ->assertJsonPath('data.today.testsTaken', 0)
            ->assertJsonPath('data.attention.openQueries', 1)
            ->assertJsonPath('data.attention.newInquiries', 1)
            ->assertJsonPath('data.attention.pendingPayments', 0)
            // Queries and inquiries together, newest first.
            ->assertJsonCount(4, 'data.recentMessages')
            ->assertJsonPath('data.recentMessages.0.kind', 'inquiry')
            ->assertJsonPath('data.recentMessages.0.name', 'Ravi Kumar')
            ->assertJsonPath('data.recentMessages.1.kind', 'query')
            ->assertJsonPath('data.recentMessages.1.title', 'Result not showing')
            ->assertJsonCount(0, 'data.courseResults');
    }

    public function test_course_results_count_the_students_and_tests_of_each_course(): void
    {
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $selection = function (): array {
            $sub = $this->subtopicOf('projectile-motion', 12);

            return ['category' => 'class', 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'board_id' => Board::query()->value('id'), 'subject_id' => $sub->topic->subject_id, 'topic_id' => $sub->topic_id];
        };
        foreach ([$this->withPackages(User::factory()->create()), $this->withPackages(User::factory()->create())] as $student) {
            $id = $this->actingAs($student)->postJson('/api/v1/attempts', $selection())->assertCreated()->json('data.id');
            $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();
        }

        $this->actingAs(User::factory()->superAdmin()->create())->getJson('/api/v1/admin/overview')->assertOk()
            ->assertJsonCount(1, 'data.courseResults')
            ->assertJsonPath('data.courseResults.0.name', 'Class 12')
            ->assertJsonPath('data.courseResults.0.category', 'class')
            ->assertJsonPath('data.courseResults.0.students', 2)
            ->assertJsonPath('data.courseResults.0.tests', 2);
    }

    public function test_a_content_manager_cannot_open_the_overview(): void
    {
        $this->actingAs(User::factory()->contentManager()->create())->getJson('/api/v1/admin/overview')->assertForbidden();
    }

    public function test_overview_revenue_and_parent_report_pdf_respect_granular_permissions(): void
    {
        $student = User::factory()->create();
        $superAdmin = User::factory()->superAdmin()->create();
        StaffRole::query()->create(['key' => 'student_viewer', 'name' => 'Student Viewer', 'access' => ['students' => ['view']]]);
        StaffRole::query()->create(['key' => 'dashboard_viewer', 'name' => 'Dashboard Viewer', 'access' => ['dashboard' => ['view']]]);

        $studentViewer = User::factory()->create(['role' => 'student_viewer']);
        $dashboardViewer = User::factory()->create(['role' => 'dashboard_viewer']);

        // Viewing students must not unlock platform overview or PDF writes.
        $this->actingAs($studentViewer)->getJson('/api/v1/admin/overview')->assertForbidden();
        $this->actingAs($studentViewer)->postJson('/api/v1/admin/students/'.IdCipher::encode($student->id).'/parent-report/pdf')->assertForbidden();

        // Dashboard-only role cannot access Super Admin executive overview, financial analytics or non-student result lookups.
        $this->actingAs($dashboardViewer)->getJson('/api/v1/admin/overview')->assertForbidden();
        $this->actingAs($dashboardViewer)->getJson('/api/v1/admin/analytics')->assertOk();
        $this->actingAs($dashboardViewer)->getJson('/api/v1/admin/revenue/analytics')->assertForbidden();
        $this->actingAs($superAdmin)->getJson('/api/v1/admin/results/students/'.IdCipher::encode($dashboardViewer->id))->assertNotFound();
    }
}
