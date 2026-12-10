<?php

namespace Tests\Feature;

use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PlanResetTest extends TestCase
{
    use RefreshDatabase;

    private function packageFor(Plan $plan, ?int $planId): Subscription
    {
        return Subscription::query()->create([
            'user_id' => User::factory()->create()->id,
            'plan_id' => $planId,
            'class_id' => $plan->class_id,
            'entrance_exam_id' => $plan->entrance_exam_id,
            'plan_name' => $plan->name,
            'amount' => $plan->price,
            'test_count' => $plan->test_count,
            'status' => Subscription::ACTIVE,
            'starts_at' => now(),
        ]);
    }

    public function test_resetting_plans_to_defaults_keeps_students_packages_linked(): void
    {
        $this->seed(CatalogSeeder::class);
        $this->seed(PlanSeeder::class);
        $plan = Plan::query()->where('category', Plan::CLASS_WISE)->where('name', 'like', '% Intermediate')->firstOrFail();
        $plan->update(['price' => 555]);
        $linked = $this->packageFor($plan, $plan->id);
        $unlinked = $this->packageFor($plan, null); // lost its link under the old reset

        $this->actingAs(User::factory()->superAdmin()->create())->postJson('/api/v1/admin/plans/reset-defaults')->assertOk();

        $this->assertSame($plan->id, $linked->fresh()->plan_id);
        $this->assertSame($plan->id, $unlinked->fresh()->plan_id);
        $this->assertSame(149, (int) $plan->fresh()->price); // defaults restored on the same plan
    }

    public function test_reset_preview_lists_price_differences_without_changing_anything(): void
    {
        $this->seed(CatalogSeeder::class);
        $this->seed(PlanSeeder::class);
        $admin = User::factory()->superAdmin()->create();

        $this->actingAs($admin)->getJson('/api/v1/admin/plans/reset-preview')
            ->assertOk()->assertJsonPath('data.isDefault', true)->assertJsonCount(0, 'data.changed');

        $plan = Plan::query()->where('category', Plan::CLASS_WISE)->where('name', 'like', '% Intermediate')->firstOrFail();
        $plan->update(['price' => 555, 'test_count' => 60]);
        $extra = Plan::query()->create(['category' => Plan::CLASS_WISE, 'class_id' => $plan->class_id, 'name' => 'Custom Pack', 'price' => 10, 'test_count' => 5, 'is_active' => true]);

        $this->actingAs($admin)->getJson('/api/v1/admin/plans/reset-preview')
            ->assertOk()
            ->assertJsonPath('data.isDefault', false)
            ->assertJsonPath('data.changed.0.name', $plan->name)
            ->assertJsonPath('data.changed.0.priceFrom', 555)
            ->assertJsonPath('data.changed.0.priceTo', 149)
            ->assertJsonPath('data.changed.0.otherChanges', ['Tests 60 → 75'])
            ->assertJsonPath('data.removed.0.name', 'Custom Pack');

        $this->assertSame(555, $plan->fresh()->price);
        $this->assertNotNull($extra->fresh());
    }
}
