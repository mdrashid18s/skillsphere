<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Note;
use App\Models\Plan;
use App\Models\Profile;
use App\Models\SchoolClass;
use App\Models\TestAttempt;
use App\Models\User;
use App\Notifications\TestResultNotification;
use App\Notifications\WeeklyDigestNotification;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class ContentAndEmailsTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->seed(PlanSeeder::class);
        $this->student = $this->withPackages(User::factory()->create());
        Profile::query()->create(['user_id' => $this->student->id]);
    }

    /** @return array<string, int|string> */
    private function classSelection(): array
    {
        $sub = $this->subtopicOf('projectile-motion', 12);

        return [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ];
    }

    private function takeTest(): string
    {
        $id = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertCreated()->json('data.id');
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        return $id;
    }

    public function test_the_result_email_is_sent_once_per_test(): void
    {
        Notification::fake();
        $id = $this->takeTest();
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk(); // a repeated submit sends nothing more

        Notification::assertSentToTimes($this->student, TestResultNotification::class, 1);
    }

    public function test_no_result_email_when_turned_off_in_settings(): void
    {
        Notification::fake();
        $this->actingAs($this->student)->patchJson('/api/v1/profile', ['notifyResults' => false, 'notifyWeekly' => true])
            ->assertOk()->assertJsonPath('data.profile.notifyResults', false)->assertJsonPath('data.profile.notifyWeekly', true);

        $this->takeTest();

        Notification::assertNotSentTo($this->student, TestResultNotification::class);
    }

    public function test_weekly_digest_goes_only_to_students_who_asked_and_only_once(): void
    {
        Notification::fake();
        $this->student->profile->update(['notify_weekly' => true]);
        $other = $this->withPackages(User::factory()->create());
        Profile::query()->create(['user_id' => $other->id, 'notify_weekly' => false]);
        $this->takeTest();

        $this->artisan('digest:weekly')->assertSuccessful();
        $this->artisan('digest:weekly')->assertSuccessful();

        Notification::assertSentToTimes($this->student, WeeklyDigestNotification::class, 1);
        Notification::assertNotSentTo($other, WeeklyDigestNotification::class);
    }

    public function test_packages_promise_notes_only_when_notes_exist(): void
    {
        $plan = Plan::query()->where('class_id', SchoolClass::query()->where('level', 12)->value('id'))->firstOrFail();
        $plan->update(['features' => ['Chapter-wise notes', 'Detailed solutions & result analysis']]);
        $features = fn () => collect($this->getJson('/api/v1/plans')->json('data.plans'))->firstWhere('id', (string) $plan->id)['features'];

        $this->assertSame(['Detailed solutions & result analysis'], $features());

        Note::query()->create(['class_id' => $plan->class_id, 'title' => 'Kinematics', 'body' => 'v = u + at', 'is_active' => true]);
        $this->assertSame(['Chapter-wise notes', 'Detailed solutions & result analysis'], $features());

        // The admin form always gets the plan as saved.
        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson('/api/v1/admin/plans')->assertOk();
    }

    public function test_content_health_shows_what_is_missing(): void
    {
        $admin = User::factory()->superAdmin()->create();

        $data = $this->actingAs($admin)->getJson('/api/v1/admin/content-health')->assertOk()->json('data');

        $this->assertSame(50, $data['target']);
        // Counted per topic (no subtopics anywhere).
        $this->assertGreaterThan(0, $data['summary']['topics']);
        $this->assertSame($data['summary']['topics'], count($data['topics']));
        $this->assertArrayNotHasKey('subtopics', $data);
        $first = $data['topics'][0];
        $this->assertSame(max(0, 50 - $first['total']), $first['missing']);

        $this->actingAs($this->student)->getJson('/api/v1/admin/content-health')->assertForbidden();
    }

    public function test_unverified_sign_ups_older_than_a_day_are_removed(): void
    {
        // Hourly tasks are due on the hour.
        $this->travelTo(now()->addHour()->startOfHour());
        $old = User::factory()->create(['email_verified_at' => null, 'created_at' => now()->subHours(25)]);
        $fresh = User::factory()->create(['email_verified_at' => null, 'created_at' => now()->subHours(2)]);
        $verified = User::factory()->create(['created_at' => now()->subDays(30)]);

        $this->artisan('schedule:run')->assertSuccessful();

        $this->assertModelMissing($old);
        $this->assertModelExists($fresh);
        $this->assertModelExists($verified);
        $this->assertTrue(TestAttempt::query()->count() === 0);
    }
}
