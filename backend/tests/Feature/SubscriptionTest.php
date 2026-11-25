<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SubscriptionTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->seed(PlanSeeder::class);
        $this->student = User::factory()->create();
        $this->admin = User::factory()->superAdmin()->create();
    }

    /** @return array<string, int> */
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

    /** @return array<string, int|string> */
    private function examSelection(string $slug = 'jee-main'): array
    {
        $sub = $this->subtopicOf('projectile-motion', examSlug: $slug);

        return [
            'category' => 'entrance',
            'exam_id' => EntranceExam::query()->where('slug', $slug)->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ];
    }

    /** @param  array<string, int|string>  $selection */
    private function takeTest(array $selection): void
    {
        $id = $this->actingAs($this->student)->postJson('/api/v1/attempts', $selection)->assertCreated()->json('data.id');
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();
    }

    private function plan(string $slug): Plan
    {
        return Plan::query()->where('entrance_exam_id', EntranceExam::query()->where('slug', $slug)->value('id'))->firstOrFail();
    }

    public function test_free_tests_belong_to_the_track_of_the_first_test(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/free-tests', ['limit' => 2])->assertOk();
        $this->actingAs($this->student)->getJson('/api/v1/subscription')->assertJsonPath('data.freeTrack', null)->assertJsonPath('data.freeRemaining', 2);

        $this->takeTest($this->classSelection());
        $this->actingAs($this->student)->getJson('/api/v1/subscription')->assertJsonPath('data.freeTrack', 'class')->assertJsonPath('data.freeRemaining', 1);

        // The other track is not free once the student has chosen classes.
        $this->postJson('/api/v1/attempts', $this->examSelection())->assertStatus(402)->assertJsonPath('code', 'subscription_required');

        $this->takeTest($this->classSelection());
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->classSelection())->assertStatus(402);
        $this->getJson('/api/v1/subscription')->assertJsonPath('data.freeRemaining', 0);
    }

    public function test_a_student_who_starts_with_entrance_gets_entrance_free_tests(): void
    {
        $this->takeTest($this->examSelection());
        $this->actingAs($this->student)->getJson('/api/v1/subscription')->assertJsonPath('data.freeTrack', 'entrance')->assertJsonPath('data.freeRemaining', 4);
        $this->postJson('/api/v1/attempts', $this->classSelection())->assertStatus(402);
    }

    public function test_an_abandoned_test_still_uses_a_free_test(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/free-tests', ['limit' => 1])->assertOk();
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->examSelection())->assertCreated();
        $this->student->attempts()->update(['status' => 'abandoned']);

        $this->postJson('/api/v1/attempts', $this->examSelection())->assertStatus(402);
    }

    public function test_an_exam_plan_unlocks_only_that_exam(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/free-tests', ['limit' => 0])->assertOk();
        $jee = $this->plan('jee-main');

        $this->actingAs($this->student)->postJson('/api/v1/subscription/requests', ['planId' => $jee->id])
            ->assertCreated()->assertJsonPath('data.pending.0.planName', 'JEE Main');

        $request = Subscription::query()->where('user_id', $this->student->id)->firstOrFail();
        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$request->id}/approve")->assertOk()->assertJsonPath('data.status', 'active');

        $this->takeTest($this->examSelection('jee-main'));
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->examSelection('jee-adv'))->assertStatus(402);

        $this->actingAs($this->admin)->postJson("/api/v1/admin/subscriptions/{$request->id}/cancel")->assertOk();
        $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->examSelection('jee-main'))->assertStatus(402);
    }

    public function test_a_package_gives_a_fixed_number_of_tests_and_free_tests_are_used_first(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/free-tests', ['limit' => 1])->assertOk();
        $plan = $this->plan('jee-main');
        $plan->update(['test_count' => 2]);
        $this->postJson("/api/v1/admin/students/{$this->student->id}/subscriptions", ['planId' => $plan->id])->assertCreated();

        // 1 free test, then the package's 2 tests, then locked.
        $this->takeTest($this->examSelection());
        $this->actingAs($this->student)->getJson('/api/v1/subscription')->assertJsonPath('data.active.0.testsLeft', 2);
        $this->takeTest($this->examSelection());
        $this->takeTest($this->examSelection());
        $this->actingAs($this->student)->getJson('/api/v1/subscription')->assertJsonCount(0, 'data.active');
        $this->postJson('/api/v1/attempts', $this->examSelection())->assertStatus(402);

        $package = Subscription::query()->where('user_id', $this->student->id)->firstOrFail();
        $this->assertNull($package->ends_at);
        $this->assertSame(2, $package->attempts()->count());
    }

    public function test_buying_the_package_again_adds_more_tests(): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/free-tests', ['limit' => 0])->assertOk();
        $plan = $this->plan('neet');
        $plan->update(['test_count' => 3]);
        $this->postJson("/api/v1/admin/students/{$this->student->id}/subscriptions", ['planId' => $plan->id])->assertCreated();
        $this->postJson("/api/v1/admin/students/{$this->student->id}/subscriptions", ['planId' => $plan->id])->assertCreated();

        $left = collect($this->actingAs($this->student)->getJson('/api/v1/subscription')->json('data.active'))->sum('testsLeft');
        $this->assertSame(6, $left);
    }

    public function test_only_the_super_admin_manages_subscriptions(): void
    {
        $this->actingAs($this->student)->getJson('/api/v1/admin/subscriptions')->assertForbidden();
        $this->actingAs(User::factory()->contentManager()->create())->getJson('/api/v1/admin/plans')->assertForbidden();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/subscriptions')->assertOk()->assertJsonPath('data.freeTestLimit', 5);
    }

    public function test_public_plans_list_every_exam_and_class(): void
    {
        $plans = $this->getJson('/api/v1/plans')->assertOk()->json('data.plans');

        $this->assertSame(EntranceExam::query()->count(), collect($plans)->where('category', 'entrance')->count());
        $this->assertSame(SchoolClass::query()->count(), collect($plans)->where('category', 'class')->count());
    }

    public function test_suspending_a_student_revokes_their_tokens(): void
    {
        $this->student->createToken('spa');
        $this->actingAs($this->admin)->putJson("/api/v1/admin/students/{$this->student->id}/status", ['status' => 'suspended'])
            ->assertOk()->assertJsonPath('data.status', 'suspended');

        $this->assertSame(0, $this->student->tokens()->count());
    }
}
