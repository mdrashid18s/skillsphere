<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BadgeRulesRequest;
use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\PointTransaction;
use App\Models\SchoolClass;
use App\Models\User;
use App\Services\Scoring\BadgeRules;
use App\Services\Scoring\BadgeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin Points & Badges page: who earns points (classes, exams, free tests, plans), how many
 * points a test's percentage earns, the badge levels, and recalculating everyone.
 */
class BadgeSettingsController extends Controller
{
    public function __construct(private readonly BadgeRules $rules, private readonly BadgeService $badges) {}

    /** GET /admin/badges — the rules, the choices (classes, exams, plans) and a few numbers. */
    public function show(): JsonResponse
    {
        return $this->ok($this->payload());
    }

    /** PUT /admin/badges — save the rules. New tests use them at once. */
    public function update(BadgeRulesRequest $request): JsonResponse
    {
        $this->rules->update($request->toRules(), $request->user()->id);

        return $this->ok($this->payload());
    }

    /** POST /admin/badges/reset — back to the default rules (config/badges.php). */
    public function reset(Request $request): JsonResponse
    {
        $this->rules->reset($request->user()->id);

        return $this->ok($this->payload());
    }

    /** POST /admin/badges/recalculate — apply the current rules to every past test and student. */
    public function recalculate(): JsonResponse
    {
        $done = $this->badges->recalculateEveryone();

        return $this->ok($this->payload() + ['recalculated' => $done]);
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $rules = $this->rules->all();

        return [
            'rules' => [
                'enabled' => $rules['enabled'],
                'classLevels' => $rules['class_levels'],
                'examIds' => $rules['exam_ids'],
                'freeTests' => $rules['free_tests'],
                'allPlans' => $rules['all_plans'],
                'planIds' => $rules['plan_ids'],
                'points' => $rules['points'],
                'tiers' => array_map(fn ($t) => [
                    'key' => $t['key'],
                    'name' => $t['name'],
                    'from' => $t['from'],
                    'levels' => $t['levels'],
                    'step' => $t['step'],
                    'image' => $t['image'] ?? null,
                    'color' => $t['color'] ?? null,
                ], $rules['tiers']),
            ],
            'levels' => $this->badges->levels($rules),
            'options' => [
                'classes' => SchoolClass::query()->orderBy('level')->get(['level', 'name'])->unique('level')
                    ->map(fn ($c) => ['level' => (int) $c->level, 'name' => $c->name])->values()->all(),
                'exams' => EntranceExam::query()->orderBy('short_name')->get(['id', 'short_name', 'name'])
                    ->map(fn ($e) => ['id' => $e->id, 'name' => $e->short_name ?: $e->name])->all(),
                'plans' => Plan::query()->with(['schoolClass:id,level,name', 'entranceExam:id,short_name'])->orderBy('category')->orderBy('class_id')->orderBy('entrance_exam_id')->orderBy('sort_order')->get()
                    ->map(fn (Plan $p) => [
                        'id' => $p->id,
                        'name' => $p->name,
                        'category' => $p->category,
                        'course' => $p->category === Plan::CLASS_WISE ? $p->schoolClass?->name : $p->entranceExam?->short_name,
                        'classLevel' => $p->schoolClass?->level,
                        'examId' => $p->entrance_exam_id,
                        'price' => $p->price,
                        'isActive' => $p->is_active,
                    ])->all(),
            ],
            'stats' => [
                'studentsWithPoints' => User::query()->where('role', User::ROLE_STUDENT)->where('total_points', '>', 0)->count(),
                'pointsAwarded' => (int) PointTransaction::query()->sum('points_awarded'),
                'testsCounted' => PointTransaction::query()->count(),
                'byTier' => User::query()->where('role', User::ROLE_STUDENT)->selectRaw('badge_tier, COUNT(*) AS n')->groupBy('badge_tier')->pluck('n', 'badge_tier')
                    ->map(fn ($n) => (int) $n)->all(),
            ],
        ];
    }
}
