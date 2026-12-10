<?php

namespace Database\Seeders;

use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\SchoolClass;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * 3 Standard Tiers for every class and entrance exam:
 *  - Basic: ₹99 (30 tests, no PYQ)
 *  - Intermediate: ₹149 (75 tests + PYQ)
 *  - Advance: ₹249 (150 tests + Full PYQ bank + Advanced Adaptive)
 */
class PlanSeeder extends Seeder
{
    public function run(): void
    {
        // Default plans are updated in place (same id), so students' packages stay linked to their plan.
        $keep = [];
        foreach (self::defaults() as $default) {
            $keep[] = Plan::query()->updateOrCreate($default['match'], $default['values'])->id;
        }

        // Plans that aren't defaults any more are removed (their packages keep the name and course).
        Plan::query()->whereNotIn('id', $keep)->delete();
        self::relinkSubscriptions();
    }

    /**
     * The 3 default tiers every class and entrance exam gets.
     *
     * @return array<string, array{price: int, test_count: int, includes_pyq: bool, features: list<string>}>
     */
    public static function tiers(): array
    {
        return [
            'Basic' => [
                'price' => 99,
                'test_count' => 30,
                'includes_pyq' => false,
                'features' => [
                    '30 Practice tests for your syllabus',
                    'Chapter & topic-wise tests',
                    'Step-by-step detailed solutions',
                    'Overall percentage & topic mastery progress',
                ],
            ],
            'Intermediate' => [
                'price' => 149,
                'test_count' => 75,
                'includes_pyq' => true,
                'features' => [
                    '75 Practice tests for your syllabus',
                    'Previous Year Questions (PYQ) included',
                    'Practice tests from any topics you pick',
                    'Step-by-step detailed solutions',
                    'Target score & weak area insights',
                ],
            ],
            'Advance' => [
                'price' => 249,
                'test_count' => 150,
                'includes_pyq' => true,
                'features' => [
                    '150 Practice tests for your syllabus',
                    'Full Previous Year Questions (PYQ) bank & year-wise tests',
                    'High-difficulty adaptive challenge papers',
                    'Practice tests across all core subjects',
                    'Priority detailed solutions & performance gap analysis',
                ],
            ],
        ];
    }

    /**
     * Every default plan: 3 tiers for each active entrance exam, then for each class (by level).
     * "match" finds the plan, "values" is what a reset writes into it.
     *
     * @return list<array{match: array<string, mixed>, values: array<string, mixed>}>
     */
    public static function defaults(): array
    {
        $tiers = self::tiers();
        $defaults = [];
        $order = 1;

        foreach (EntranceExam::query()->where('is_active', true)->orderBy('id')->get() as $exam) {
            foreach ($tiers as $tierName => $def) {
                $defaults[] = [
                    'match' => ['category' => Plan::ENTRANCE, 'entrance_exam_id' => $exam->id, 'name' => "{$exam->short_name} {$tierName}"],
                    'values' => [
                        'class_id' => null,
                        'description' => "{$exam->short_name} {$tierName} package with {$def['test_count']} tests & notes",
                        'price' => $def['price'],
                        'test_count' => $def['test_count'],
                        'features' => $def['features'],
                        'duration_days' => null,
                        'includes_pyq' => $def['includes_pyq'],
                        'sort_order' => $order++,
                        'is_active' => true,
                    ],
                ];
            }
        }

        foreach (SchoolClass::query()->orderBy('level')->get() as $class) {
            foreach ($tiers as $tierName => $def) {
                $defaults[] = [
                    'match' => ['category' => Plan::CLASS_WISE, 'class_id' => $class->id, 'name' => "{$class->name} {$tierName}"],
                    'values' => [
                        'entrance_exam_id' => null,
                        'description' => "{$class->name} {$tierName} package with {$def['test_count']} tests & all subjects notes",
                        'price' => $def['price'],
                        'test_count' => $def['test_count'],
                        'features' => $def['features'],
                        'duration_days' => null,
                        'includes_pyq' => $def['includes_pyq'],
                        'sort_order' => $order++,
                        'is_active' => true,
                    ],
                ];
            }
        }

        return $defaults;
    }

    /**
     * Packages whose plan was re-created (plan_id lost) are linked again to the plan with the same
     * name for the same class or exam. Returns how many were linked.
     */
    public static function relinkSubscriptions(): int
    {
        $linked = 0;
        DB::table('subscriptions')->whereNull('plan_id')->whereNotNull('plan_name')->orderBy('id')->get(['id', 'plan_name', 'class_id', 'entrance_exam_id'])
            ->each(function ($s) use (&$linked) {
                $planId = Plan::query()->where('name', $s->plan_name)
                    ->when($s->class_id, fn ($q) => $q->where('class_id', $s->class_id), fn ($q) => $q->where('entrance_exam_id', $s->entrance_exam_id))
                    ->value('id');
                if ($planId) {
                    $linked += DB::table('subscriptions')->where('id', $s->id)->update(['plan_id' => $planId]);
                }
            });

        return $linked;
    }
}
