<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\PublicCatalogController;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Subscriptions\SubscriptionService;
use App\Services\Testing\TestRules;
use Database\Seeders\PlanSeeder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Super admin: plans, subscription requests, direct grants and the free-test allowance. */
class SubscriptionController extends Controller
{
    public function __construct(private readonly SubscriptionService $subscriptions) {}

    /** GET /admin/subscriptions?status=pending|active|all */
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status', 'all');

        $rows = Subscription::query()->with('user:id,name,email,mobile')
            ->when($status === 'pending', fn ($q) => $q->where('status', Subscription::PENDING))
            ->withCount('attempts')
            ->when($status === 'active', fn ($q) => $q->current())
            ->latest('id')->limit(500)->get()
            ->map(fn (Subscription $s) => [
                ...$s->toApi(),
                'student' => ['id' => (string) $s->user_id, 'name' => $s->user?->name, 'email' => $s->user?->email, 'mobile' => $s->user?->mobile],
            ]);

        return $this->ok([
            'subscriptions' => $rows,
            'stats' => [
                'pending' => Subscription::query()->where('status', Subscription::PENDING)->count(),
                'active' => Subscription::query()->current()->distinct()->count('user_id'),
                'revenue' => (int) Subscription::query()->whereIn('status', [Subscription::ACTIVE, Subscription::CANCELLED])->whereNotNull('approved_by')->sum('amount'),
            ],
            'freeTestLimit' => $this->subscriptions->freeTestLimit(),
        ]);
    }

    /** POST /admin/subscriptions/{subscription}/approve */
    public function approve(Request $request, Subscription $subscription): JsonResponse
    {
        $note = $request->validate(['note' => ['nullable', 'string', 'max:255']])['note'] ?? null;

        return $this->ok($this->subscriptions->approve($subscription, $request->user(), $note)->toApi());
    }

    /** POST /admin/subscriptions/{subscription}/reject */
    public function reject(Request $request, Subscription $subscription): JsonResponse
    {
        $note = $request->validate(['note' => ['nullable', 'string', 'max:255']])['note'] ?? null;

        return $this->ok($this->subscriptions->reject($subscription, $note)->toApi());
    }

    /** POST /admin/subscriptions/{subscription}/cancel */
    public function cancel(Request $request, Subscription $subscription): JsonResponse
    {
        $note = $request->validate(['note' => ['nullable', 'string', 'max:255']])['note'] ?? null;

        return $this->ok($this->subscriptions->cancel($subscription, $note)->toApi());
    }

    /** POST /admin/subscriptions/{subscription}/refund { amount?, note? } — record money returned (paid back by Razorpay / UPI). */
    public function refund(Request $request, Subscription $subscription): JsonResponse
    {
        $v = $request->validate(['amount' => ['nullable', 'integer', 'min:0'], 'note' => ['nullable', 'string', 'max:255']]);

        return $this->ok($this->subscriptions->refund($subscription, $v['amount'] ?? null, null, $v['note'] ?? null)->toApi());
    }

    /** POST /admin/students/{student}/subscriptions { planId, days?, note? } */
    public function grant(Request $request, User $student): JsonResponse
    {
        abort_unless($student->role === User::ROLE_STUDENT, 404);
        $data = $request->validate([
            'planId' => ['required', 'integer', 'exists:plans,id'],
            'days' => ['nullable', 'integer', 'min:1', 'max:1825'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);
        $this->subscriptions->grant($student, Plan::query()->findOrFail($data['planId']), $request->user(), $data['days'] ?? null, $data['note'] ?? null);

        return $this->ok($this->subscriptions->summary($student), 201);
    }

    /** GET /admin/plans */
    public function plans(): JsonResponse
    {
        return $this->ok($this->subscriptions->plans(false));
    }

    /** GET /admin/plans/meta */
    public function meta(TestRules $rules): JsonResponse
    {
        return $this->ok([
            'freeTestLimit' => $this->subscriptions->freeTestLimit(),
            'featurePresets' => config('course_settings.feature_presets', []),
            'testRules' => $rules->toApi(),
            'defaultConfig' => [
                'freeTestLimit' => config('course_settings.free_test_limit', 5),
                'testRules' => config('course_settings.test_rules', []),
            ],
        ]);
    }

    /**
     * GET /admin/plans/reset-preview — what "Reset" would change, without changing anything:
     * plans whose price (or tests, features, on/off…) differs from the default, default plans that
     * are missing and would be added, and extra plans that would be removed.
     */
    public function resetPreview(): JsonResponse
    {
        $changed = [];
        $added = [];
        $keep = [];

        foreach (PlanSeeder::defaults() as $default) {
            $plan = Plan::query()->where($default['match'])->first();
            if (! $plan) {
                $added[] = ['name' => $default['match']['name'], 'price' => $default['values']['price']];

                continue;
            }
            $keep[] = $plan->id;
            $to = $default['values'];

            $other = [];
            if ($plan->test_count !== $to['test_count']) {
                $other[] = 'Tests '.($plan->test_count ?? 'unlimited').' → '.$to['test_count'];
            }
            if (array_values($plan->features ?? []) !== $to['features']) {
                $other[] = 'Features';
            }
            if ($plan->includesPyq() !== $to['includes_pyq']) {
                $other[] = $to['includes_pyq'] ? 'PYQ on' : 'PYQ off';
            }
            if ($plan->duration_days !== $to['duration_days']) {
                $other[] = 'No expiry';
            }
            if (! $plan->is_active) {
                $other[] = 'Turned on';
            }
            if ($plan->description !== $to['description']) {
                $other[] = 'Description';
            }

            if ($plan->price !== $to['price'] || $other) {
                $changed[] = [
                    'id' => (string) $plan->id,
                    'name' => $plan->name,
                    'category' => $plan->category,
                    'priceFrom' => $plan->price,
                    'priceTo' => $to['price'],
                    'otherChanges' => $other,
                ];
            }
        }

        $removed = Plan::query()->whereNotIn('id', $keep)->orderBy('name')->get(['id', 'name', 'price'])
            ->map(fn (Plan $p) => ['name' => $p->name, 'price' => $p->price])->all();

        return $this->ok([
            'isDefault' => ! $changed && ! $added && ! $removed,
            'changed' => $changed,
            'added' => $added,
            'removed' => $removed,
        ]);
    }

    /** POST /admin/plans/reset-defaults */
    public function resetDefaults(): JsonResponse
    {
        (new PlanSeeder)->run();
        $this->flushCaches();

        return $this->ok([
            'message' => 'Course plans restored to default configuration.',
            'plans' => $this->subscriptions->plans(false),
        ]);
    }

    /** POST /admin/plans/batch-update */
    public function batchUpdate(Request $request): JsonResponse
    {
        $v = $request->validate([
            'plans' => ['required', 'array'],
            'plans.*.id' => ['required', 'integer', 'exists:plans,id'],
            'plans.*.price' => ['required', 'integer', 'min:0'],
            'plans.*.testCount' => ['nullable', 'integer', 'min:1'],
            'plans.*.features' => ['nullable', 'array'],
            'plans.*.features.*' => ['string'],
            'plans.*.isActive' => ['sometimes', 'boolean'],
            'plans.*.durationDays' => ['nullable', 'integer'],
            'plans.*.includesPyq' => ['sometimes', 'boolean'],
        ]);

        foreach ($v['plans'] as $pData) {
            $plan = Plan::query()->find($pData['id']);
            if ($plan) {
                $plan->update([
                    'price' => $pData['price'],
                    'test_count' => $pData['testCount'] ?? null,
                    'features' => isset($pData['features']) ? array_values(array_filter(array_map('trim', $pData['features']))) : $plan->features,
                    'is_active' => $pData['isActive'] ?? $plan->is_active,
                    'duration_days' => $pData['durationDays'] ?? $plan->duration_days,
                    'includes_pyq' => $pData['includesPyq'] ?? $plan->includes_pyq,
                ]);
            }
        }
        $this->flushCaches();

        return $this->ok($this->subscriptions->plans(false));
    }

    /** POST /admin/plans */
    public function storePlan(Request $request): JsonResponse
    {
        $attrs = $this->planAttributes($request);
        // No order given: the new plan goes last.
        $attrs['sort_order'] ??= ((int) Plan::query()->max('sort_order')) + 1;
        Plan::query()->create($attrs);
        $this->flushCaches();

        return $this->ok($this->subscriptions->plans(false), 201);
    }

    /** PUT /admin/plans/{plan} */
    public function updatePlan(Request $request, Plan $plan): JsonResponse
    {
        $attrs = $this->planAttributes($request);
        // No order given: the plan keeps its place.
        $attrs['sort_order'] ??= $plan->sort_order;
        $plan->update($attrs);
        $this->flushCaches();

        return $this->ok($this->subscriptions->plans(false));
    }

    /** PUT /admin/plans/{plan}/status { isActive: bool } */
    public function updatePlanStatus(Request $request, Plan $plan): JsonResponse
    {
        $isActive = $request->validate(['isActive' => ['required', 'boolean']])['isActive'];
        $plan->forceFill(['is_active' => $isActive])->save();
        $this->flushCaches();

        return $this->ok(['id' => (string) $plan->id, 'isActive' => (bool) $plan->is_active]);
    }

    /** DELETE /admin/plans/{plan} — past subscriptions keep their plan name snapshot. */
    public function destroyPlan(Plan $plan): JsonResponse
    {
        $plan->delete();
        $this->flushCaches();

        return $this->ok($this->subscriptions->plans(false));
    }

    /** PUT /admin/free-tests { limit } */
    public function updateFreeTests(Request $request): JsonResponse
    {
        $limit = $request->validate(['limit' => ['required', 'integer', 'min:0', 'max:1000']])['limit'];
        $res = ['freeTestLimit' => $this->subscriptions->setFreeTestLimit($limit, $request->user()->id)];
        $this->flushCaches();

        return $this->ok($res);
    }

    private function flushCaches(): void
    {
        PublicCatalogController::flushCache();
        AdminController::flushAnalyticsCache();
    }

    /** @return array<string, mixed> */
    private function planAttributes(Request $request): array
    {
        $v = $request->validate([
            'category' => ['required', 'in:class,entrance'],
            'classId' => ['required_if:category,class', 'nullable', 'integer', 'exists:classes,id'],
            'examId' => ['required_if:category,entrance', 'nullable', 'integer', 'exists:entrance_exams,id'],
            'name' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'price' => ['required', 'integer', 'min:0', 'max:1000000'],
            'testCount' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'features' => ['nullable', 'array'],
            'features.*' => ['string', 'max:255'],
            // Empty = no expiry (the package lasts until its tests are used).
            'durationDays' => ['nullable', 'integer', 'min:1', 'max:1825'],
            'includesPyq' => ['sometimes', 'boolean'],
            'isActive' => ['sometimes', 'boolean'],
            'sortOrder' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $isClass = $v['category'] === Plan::CLASS_WISE;

        return [
            'category' => $v['category'],
            'class_id' => $isClass ? $v['classId'] : null,
            'entrance_exam_id' => $isClass ? null : $v['examId'],
            'name' => trim($v['name']),
            'description' => $v['description'] ?? null,
            'price' => $v['price'],
            'test_count' => $v['testCount'] ?? null,
            'features' => array_values(array_filter(array_map('trim', $v['features'] ?? []))),
            'duration_days' => $v['durationDays'] ?? null,
            'includes_pyq' => $v['includesPyq'] ?? ! str_ends_with(strtolower(trim($v['name'])), ' basic'),
            'is_active' => $v['isActive'] ?? true,
            'sort_order' => $v['sortOrder'] ?? null,
        ];
    }
}
