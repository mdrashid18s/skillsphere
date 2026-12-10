<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ActivityTrackingTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, mixed> */
    private function batch(string $session = 'sess_abc123'): array
    {
        return [
            'sessionId' => $session,
            'events' => [
                ['category' => 'page', 'action' => 'view', 'url' => '/tests/entrance/neet', 'title' => 'NEET mock tests', 'referrer' => '/'],
                ['category' => 'page', 'action' => 'leave', 'url' => '/tests/entrance/neet', 'durationMs' => 42000],
                ['category' => 'navigation', 'action' => 'back', 'url' => '/', 'referrer' => '/tests/entrance/neet'],
                ['category' => 'click', 'action' => 'button', 'label' => 'Start free test', 'url' => '/', 'data' => ['href' => '/signup']],
            ],
        ];
    }

    public function test_a_guest_journey_is_stored(): void
    {
        $this->withHeader('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148')
            ->postJson('/api/v1/track', $this->batch())->assertNoContent();

        $this->assertSame(4, ActivityLog::query()->count());
        $leave = ActivityLog::query()->where('event_action', 'leave')->firstOrFail();
        $this->assertSame('guest', $leave->user_type);
        $this->assertNull($leave->user_id);
        $this->assertSame(42000, $leave->duration_ms);
        $this->assertSame('mobile', $leave->device_type);
        $this->assertSame(['href' => '/signup'], ActivityLog::query()->where('event_category', 'click')->firstOrFail()->event_data);
    }

    public function test_a_signed_in_student_is_attached_to_their_events(): void
    {
        $student = User::factory()->create(['name' => 'Riya Sen']);
        $token = $student->createToken('spa')->plainTextToken;

        $this->withToken($token)->postJson('/api/v1/track', $this->batch('sess_riya'))->assertNoContent();

        $row = ActivityLog::query()->firstOrFail();
        $this->assertSame($student->id, $row->user_id);
        $this->assertSame('student', $row->user_type);
        $this->assertSame('Riya Sen', $row->name);
        $this->assertSame($student->email, $row->email);
    }

    public function test_bad_batches_are_rejected(): void
    {
        $this->postJson('/api/v1/track', ['sessionId' => 'bad id!', 'events' => []])->assertStatus(422);
        $this->postJson('/api/v1/track', ['sessionId' => 'ok', 'events' => array_fill(0, 51, ['category' => 'page', 'action' => 'view', 'url' => '/'])])->assertStatus(422);
        $this->assertSame(0, ActivityLog::query()->count());
    }

    public function test_only_the_admin_can_read_journeys(): void
    {
        $student = User::factory()->create();
        $this->withToken($student->createToken('spa')->plainTextToken)->postJson('/api/v1/track', $this->batch())->assertNoContent();
        $this->app['auth']->forgetGuards();

        $this->actingAs($student)->getJson('/api/v1/admin/activity')->assertForbidden();

        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson("/api/v1/admin/activity?userId={$student->id}")->assertOk()
            ->assertJsonPath('meta.total', 4)
            ->assertJsonPath('data.0.category', 'click');
        $this->getJson("/api/v1/admin/activity/dates?userId={$student->id}&days=7")->assertOk()
            ->assertJsonPath('data.0.count', 4);
        $this->getJson('/api/v1/admin/activity/summary?days=7')->assertOk()
            ->assertJsonPath('data.pageViews', 1)
            ->assertJsonPath('data.students', 1)
            ->assertJsonPath('data.backFrom.0.page', '/tests/entrance/neet')
            ->assertJsonPath('data.avgTimeOnPage.0.avgSeconds', 42);

        $this->getJson('/api/v1/admin/activity/students?q='.urlencode(substr($student->name, 0, 3)))->assertOk()
            ->assertJsonPath('data.0.id', (string) $student->id)
            ->assertJsonPath('data.0.events', 4);
        $this->getJson('/api/v1/admin/activity/students?q='.$student->id)->assertOk()->assertJsonPath('data.0.id', (string) $student->id);
        $this->getJson('/api/v1/admin/activity/summary?days=7&userId=999999')->assertOk()->assertJsonPath('data.pageViews', 0);
    }
}
