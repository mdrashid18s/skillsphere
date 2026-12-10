<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Plan;
use App\Models\PointTransaction;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\TestAttempt;
use App\Models\User;
use App\Services\Scoring\BadgeService;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Student points & badges, as in the Skills Sphere brief (rules in config/badges.php). */
class BadgeSystemTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        // The sample questions are Class 12; let that class earn points for these tests.
        config(['badges.class_levels' => [12]]);
    }

    /** Take the Class 12 projectile-motion test, answering the first $right questions correctly. */
    private function takeTest(User $student, int $right): string
    {
        $sub = $this->subtopicOf('projectile-motion', 12);
        $id = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
        ])->assertCreated()->json('data.id');

        $attempt = TestAttempt::query()->where('public_id', $id)->firstOrFail();
        foreach ($attempt->answers()->with('question.options')->get()->take($right) as $row) {
            $this->putJson("/api/v1/attempts/{$id}/answers/{$row->question_id}", ['selected_option' => $row->displayKeyFor($row->question->correctLabel()), 'marked_for_review' => false, 'time_spent' => 5])->assertOk();
        }
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        return $id;
    }

    public function test_points_follow_the_percentage_bands(): void
    {
        $badges = app(BadgeService::class);
        $cases = [[0, 0], [70, 0], [70.4, 0], [70.5, 1], [71, 1], [74, 1], [75, 2], [79, 2], [80, 5], [85, 5], [86, 10], [89, 10], [90, 15], [95, 15], [100, 15]];
        foreach ($cases as [$pct, $points]) {
            $this->assertSame($points, $badges->pointsFor((float) $pct), "{$pct}%");
        }
    }

    public function test_badges_follow_the_lifetime_total(): void
    {
        $badges = app(BadgeService::class);
        $label = fn (int $t) => $badges->badgeFor($t)['current']['label'];

        $this->assertSame('Bronze 1', $label(0));
        $this->assertSame('Bronze 1', $label(99));
        $this->assertSame('Bronze 2', $label(100));
        $this->assertSame('Silver 1', $label(500));
        $this->assertSame('Gold 1', $label(1000));
        $this->assertSame('Diamond 5', $label(1999));
        $this->assertSame('Master', $label(2000));
        $this->assertSame('Master', $label(2499));
        $this->assertSame('Grand Master', $label(2500));
        $this->assertNull($badges->badgeFor(2500)['next']);
        $this->assertCount(22, $badges->levels());

        // Bronze 4 at 350 points: 50 more for Bronze 5, half way there.
        $at350 = $badges->badgeFor(350);
        $this->assertSame('Bronze 4', $at350['current']['label']);
        $this->assertSame('Bronze 5', $at350['next']['label']);
        $this->assertSame(50, $at350['remaining']);
        $this->assertSame(50, $at350['progress']);
    }

    public function test_a_new_account_starts_at_bronze_1_with_100_points_to_bronze_2(): void
    {
        $student = User::factory()->create();
        $this->assertSame('bronze', $student->fresh()->badge_tier);
        $this->assertSame(1, $student->fresh()->badge_level);

        $this->actingAs($student)->getJson('/api/v1/badges')->assertOk()
            ->assertJsonPath('data.totalPoints', 0)
            ->assertJsonPath('data.badge.label', 'Bronze 1')
            ->assertJsonPath('data.next.label', 'Bronze 2')
            ->assertJsonPath('data.remaining', 100)
            ->assertJsonPath('data.progress', 0)
            ->assertJsonCount(0, 'data.newUnlocks');
    }

    public function test_a_test_awards_points_once_and_unlocks_the_next_badge(): void
    {
        $student = $this->withPackages(User::factory()->create());
        $student->profile()->updateOrCreate([], ['current_class' => 12]);
        // The brief's worked example: 85 points + a 100% test (15 points) = 100 points → Bronze 2.
        $student->forceFill(['total_points' => 85])->save();

        $id = $this->takeTest($student, 50); // every answer right: 100%

        $data = $this->actingAs($student)->getJson('/api/v1/badges')->assertOk()->json('data');
        $this->assertSame(100, $data['totalPoints']);
        $this->assertSame('Bronze 2', $data['badge']['label']);
        $this->assertSame('Bronze 3', $data['next']['label']);
        $this->assertSame(100, $data['remaining']);
        $this->assertSame([['testTitle' => $data['history'][0]['testTitle'], 'attemptId' => $id, 'date' => $data['history'][0]['date'], 'percentage' => 100, 'points' => 15]], $data['history']);
        $this->assertSame(['Bronze 2'], array_column($data['newUnlocks'], 'label'));
        $this->assertTrue(collect($data['collection'])->firstWhere('label', 'Bronze 2')['unlocked']);
        $this->assertFalse(collect($data['collection'])->firstWhere('label', 'Bronze 3')['unlocked']);

        // The celebration is shown once.
        $this->postJson('/api/v1/badges/seen')->assertNoContent();
        $this->getJson('/api/v1/badges')->assertJsonCount(0, 'data.newUnlocks');

        // Submitting again changes nothing: one award per test.
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();
        $this->assertSame(1, PointTransaction::query()->where('user_id', $student->id)->count());
        $this->assertSame(100, $student->fresh()->total_points);
    }

    public function test_past_tests_are_awarded_by_the_recalculate_command_without_a_celebration(): void
    {
        $student = $this->withPackages(User::factory()->create());
        config(['badges.class_levels' => []]); // taken before points existed
        $this->takeTest($student, 50);
        $this->assertSame(0, PointTransaction::query()->count());

        config(['badges.class_levels' => [12]]);
        $this->artisan('badges:recalculate')->assertSuccessful();

        $this->assertSame(15, $student->fresh()->total_points);
        $this->actingAs($student)->getJson('/api/v1/badges')->assertJsonPath('data.totalPoints', 15)->assertJsonCount(0, 'data.newUnlocks');
        // Running it again changes nothing.
        $this->artisan('badges:recalculate')->assertSuccessful();
        $this->assertSame(1, PointTransaction::query()->count());
    }

    /** The admin page's rules as sent by the page (camelCase), with the given changes. */
    private function adminRules(array $changes = []): array
    {
        $admin = User::factory()->superAdmin()->create();
        $rules = $this->actingAs($admin)->getJson('/api/v1/admin/badges')->assertOk()->json('data.rules');

        return array_replace($rules, $changes);
    }

    private function saveRules(array $rules): TestResponse
    {
        return $this->actingAs(User::factory()->superAdmin()->create())->putJson('/api/v1/admin/badges', $rules);
    }

    private function subscribe(User $student, Plan $plan): void
    {
        Subscription::query()->create(['user_id' => $student->id, 'plan_id' => $plan->id, 'class_id' => $plan->class_id, 'plan_name' => $plan->name, 'amount' => 999, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subMinute()]);
    }

    public function test_only_admins_can_see_and_change_the_rules(): void
    {
        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/badges')->assertForbidden();

        $data = $this->actingAs(User::factory()->superAdmin()->create())->getJson('/api/v1/admin/badges')->assertOk()->json('data');
        $this->assertTrue($data['rules']['enabled']);
        $this->assertSame([12], $data['rules']['classLevels']);
        $this->assertSame(['min' => 90, 'max' => 100, 'points' => 15], $data['rules']['points'][0]);
        $this->assertSame(['bronze', 'silver', 'gold', 'diamond', 'master', 'grand_master'], array_column($data['rules']['tiers'], 'key'));
        $this->assertSame([0, 500, 1000, 1500, 2000, 2500], array_column($data['rules']['tiers'], 'from'));
    }

    public function test_the_admin_changes_points_and_badge_levels(): void
    {
        $rules = $this->adminRules([
            'points' => [['min' => 0, 'max' => 49, 'points' => 0], ['min' => 50, 'max' => 100, 'points' => 20]],
        ]);
        $rules['tiers'][0] = array_replace($rules['tiers'][0], ['name' => 'Copper', 'levels' => 4, 'step' => 50]);
        $saved = $this->saveRules($rules)->assertOk()->json('data.rules');

        // Bronze is now "Copper" 1–4 of 50 points each, so Silver starts at 200.
        $this->assertSame([0, 200, 700, 1200, 1700, 2200], array_column($saved['tiers'], 'from'));
        $badges = app(BadgeService::class);
        $this->assertSame(20, $badges->pointsFor(50));
        $this->assertSame('Copper 2', $badges->badgeFor(50)['current']['label']);
        $this->assertSame('Silver 1', $badges->badgeFor(200)['current']['label']);

        // Reset brings back the defaults.
        $this->actingAs(User::factory()->superAdmin()->create())->postJson('/api/v1/admin/badges/reset')->assertOk()
            ->assertJsonPath('data.rules.tiers.0.name', 'Bronze');
    }

    public function test_point_bands_must_cover_0_to_100_once_each(): void
    {
        $overlap = $this->adminRules(['points' => [['min' => 0, 'max' => 60, 'points' => 0], ['min' => 50, 'max' => 100, 'points' => 5]]]);
        $this->saveRules($overlap)->assertStatus(422)->assertJsonValidationErrors('points');

        $gap = $this->adminRules(['points' => [['min' => 0, 'max' => 40, 'points' => 0], ['min' => 50, 'max' => 100, 'points' => 5]]]);
        $this->saveRules($gap)->assertStatus(422)->assertJsonValidationErrors('points');

        $backwards = $this->adminRules(['points' => [['min' => 0, 'max' => 100, 'points' => 0], ['min' => 60, 'max' => 50, 'points' => 5]]]);
        $this->saveRules($backwards)->assertStatus(422)->assertJsonValidationErrors('points.1.max');
    }

    public function test_free_tests_and_plans_earn_points_only_when_the_admin_allows_it(): void
    {
        $this->seed(PlanSeeder::class);
        $classId = SchoolClass::query()->where('level', 12)->value('id');
        [$chosen, $other] = Plan::query()->where('class_id', $classId)->orderBy('id')->take(2)->get()->all();

        $this->saveRules($this->adminRules(['freeTests' => false, 'allPlans' => false, 'planIds' => [$chosen->id]]))->assertOk();

        // A test taken with a plan that is not chosen earns nothing …
        $withOther = User::factory()->create();
        $this->subscribe($withOther, $other);
        $this->takeTest($withOther, 50);
        $this->assertSame(0, PointTransaction::query()->where('user_id', $withOther->id)->count());

        // … but one taken with a chosen plan does.
        $withChosen = User::factory()->create();
        $this->subscribe($withChosen, $chosen);
        $this->takeTest($withChosen, 50);
        $this->assertSame(15, $withChosen->fresh()->total_points);
    }

    public function test_switching_the_system_off_stops_points(): void
    {
        $this->saveRules($this->adminRules(['enabled' => false]))->assertOk();
        $student = $this->withPackages(User::factory()->create());
        $this->takeTest($student, 50);

        $this->assertSame(0, PointTransaction::query()->count());
        $this->actingAs($student)->getJson('/api/v1/badges')->assertOk()->assertJsonPath('data.enabled', false);
    }

    public function test_recalculate_applies_new_rules_to_past_tests(): void
    {
        $student = $this->withPackages(User::factory()->create());
        $this->takeTest($student, 50); // 100%: 15 points
        $this->assertSame(15, $student->fresh()->total_points);

        $this->saveRules($this->adminRules(['points' => [['min' => 0, 'max' => 89, 'points' => 0], ['min' => 90, 'max' => 100, 'points' => 40]]]))->assertOk();
        $this->assertSame(15, $student->fresh()->total_points); // saved rules alone change only new tests

        $this->actingAs(User::factory()->superAdmin()->create())->postJson('/api/v1/admin/badges/recalculate')->assertOk()
            ->assertJsonPath('data.recalculated.students', 1);
        $this->assertSame(40, $student->fresh()->total_points);
    }

    public function test_low_scores_earn_nothing_and_other_classes_are_not_counted(): void
    {
        $student = $this->withPackages(User::factory()->create());
        $this->takeTest($student, 10); // 20%: 0 points, but the test is recorded
        $this->assertSame(0, PointTransaction::query()->where('user_id', $student->id)->value('points_awarded'));
        $this->assertSame('bronze', $student->fresh()->badge_tier);

        // Class 12 is not in the eligible classes any more: new tests earn nothing.
        config(['badges.class_levels' => [1, 2, 3, 4, 5, 6, 7, 8]]);
        $other = $this->withPackages(User::factory()->create());
        $this->takeTest($other, 50);
        $this->assertSame(0, PointTransaction::query()->where('user_id', $other->id)->count());
        $this->assertSame(0, $other->fresh()->total_points);
    }
}
