<?php

namespace Database\Seeders;

use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\SchoolClass;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * 3 Standard Tiers for every class and entrance exam:
 *  - Basic: ₹99 (30 tests)
 *  - Intermediate: ₹149 (75 tests + practice papers)
 *  - Advance: ₹249 (150 tests + practice papers + Advanced Adaptive)
 */
class PlanSeeder extends Seeder
{
    public function run(): void
    {
        $tiers = [
            'Basic' => [
                'price' => 99,
                'test_count' => 30,
                'features' => [
                    '30 Practice tests for your syllabus',
                    'Chapter & topic-wise mock tests',
                    'Step-by-step detailed solutions',
                    'Skill score & topic mastery progress',
                ],
            ],
            'Intermediate' => [
                'price' => 149,
                'test_count' => 75,
                'features' => [
                    '75 Practice tests for your syllabus',
                    'Practice papers (Set 1–10) for every subject',
                    'Full syllabus & term mock tests',
                    'Step-by-step detailed solutions',
                    'Target score & weak area insights',
                ],
            ],
            'Advance' => [
                'price' => 249,
                'test_count' => 150,
                'features' => [
                    '150 Practice tests for your syllabus',
                    'Practice papers (Set 1–10) for every subject',
                    'High-difficulty adaptive challenge papers',
                    'Full syllabus mocks with all core subjects',
                    'Priority detailed solutions & performance gap analysis',
                ],
            ],
        ];

        // Default plans are updated in place (same id), so students' packages stay linked to their plan.
        $keep = [];

        // 1. Entrance exams 3 tiers
        $order = 1;
        foreach (EntranceExam::query()->where('is_active', true)->orderBy('id')->get() as $exam) {
            foreach ($tiers as $tierName => $def) {
                $keep[] = Plan::query()->updateOrCreate([
                    'category' => Plan::ENTRANCE,
                    'entrance_exam_id' => $exam->id,
                    'name' => "{$exam->short_name} {$tierName}",
                ], [
                    'class_id' => null,
                    'description' => "{$exam->short_name} {$tierName} package with {$def['test_count']} tests & notes",
                    'price' => $def['price'],
                    'test_count' => $def['test_count'],
                    'features' => $def['features'],
                    'duration_days' => null,
                    'sort_order' => $order++,
                    'is_active' => true,
                ])->id;
            }
        }

        // 2. School classes 3 tiers
        foreach (SchoolClass::query()->orderBy('level')->get() as $class) {
            foreach ($tiers as $tierName => $def) {
                $keep[] = Plan::query()->updateOrCreate([
                    'category' => Plan::CLASS_WISE,
                    'class_id' => $class->id,
                    'name' => "{$class->name} {$tierName}",
                ], [
                    'entrance_exam_id' => null,
                    'description' => "{$class->name} {$tierName} package with {$def['test_count']} tests & all subjects notes",
                    'price' => $def['price'],
                    'test_count' => $def['test_count'],
                    'features' => $def['features'],
                    'duration_days' => null,
                    'sort_order' => $order++,
                    'is_active' => true,
                ])->id;
            }
        }

        // Plans that aren't defaults any more are removed (their packages keep the name and course).
        Plan::query()->whereNotIn('id', $keep)->delete();
        self::relinkSubscriptions();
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
