<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\SchoolClass;
use App\Models\TestAttemptEvent;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TestLogTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->student = User::factory()->create();
    }

    private function startAttempt(): string
    {
        $sub = $this->subtopicOf('projectile-motion', 12);

        return $this->actingAs($this->student)->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ])->assertCreated()->json('data.id');
    }

    public function test_a_test_is_logged_from_start_to_submit(): void
    {
        $id = $this->startAttempt();

        $this->postJson("/api/v1/attempts/{$id}/events", ['events' => [
            ['type' => 'opened', 'data' => ['resumed' => false]],
            ['type' => 'answer_select', 'q' => 1, 'data' => ['option' => 'B']],
            ['type' => 'navigate', 'q' => 2, 'data' => ['from' => 1, 'to' => 2, 'via' => 'next']],
            ['type' => 'tab_hidden', 'q' => 2],
            ['type' => 'tab_visible', 'q' => 2, 'durationMs' => 7400],
        ]])->assertNoContent();
        $this->postJson("/api/v1/attempts/{$id}/focus-lost")->assertOk();
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        $this->assertSame(
            ['started', 'opened', 'answer_select', 'navigate', 'tab_hidden', 'tab_visible', 'warning', 'submitted'],
            TestAttemptEvent::query()->orderBy('id')->pluck('type')->all(),
        );
        $submitted = TestAttemptEvent::query()->where('type', 'submitted')->firstOrFail();
        $this->assertSame('server', $submitted->source);
        $this->assertSame('manual', $submitted->data['reason']);
        $this->assertSame(1, $submitted->data['warnings']);

        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson("/api/v1/admin/test-logs?userId={$this->student->id}")->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.stats.withWarnings', 1)
            ->assertJsonPath('data.0.id', $id)
            ->assertJsonPath('data.0.warnings', 1)
            ->assertJsonPath('data.0.counts.tabSwitches', 1)
            ->assertJsonPath('data.0.counts.awaySeconds', 7)
            ->assertJsonPath('data.0.counts.answerClicks', 1);
        $this->getJson("/api/v1/admin/test-logs/{$id}")->assertOk()
            ->assertJsonPath('data.attempt.status', 'submitted')
            ->assertJsonPath('data.events.0.type', 'started')
            ->assertJsonPath('data.events.2.questionNo', 1)
            ->assertJsonCount(8, 'data.events');
    }

    public function test_students_cannot_send_server_events_or_log_others_tests(): void
    {
        $id = $this->startAttempt();

        $this->postJson("/api/v1/attempts/{$id}/events", ['events' => [['type' => 'submitted']]])->assertStatus(422);
        $this->actingAs(User::factory()->create())
            ->postJson("/api/v1/attempts/{$id}/events", ['events' => [['type' => 'opened']]])->assertNotFound();
        $this->assertSame(['started'], TestAttemptEvent::query()->pluck('type')->all());
    }

    public function test_only_admins_can_read_test_logs(): void
    {
        $id = $this->startAttempt();

        $this->getJson('/api/v1/admin/test-logs')->assertForbidden();
        $this->getJson("/api/v1/admin/test-logs/{$id}")->assertForbidden();
    }
}
