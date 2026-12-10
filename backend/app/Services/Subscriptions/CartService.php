<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * The student's cart: the packages they want to buy together, priced with an optional coupon.
 *
 *  - Every package must be on sale, at most one package per course (class or exam), and not a course
 *    the student already has.
 *  - A coupon applies to one package in the cart: the one it gives the biggest discount on.
 */
class CartService
{
    public function __construct(
        private readonly SubscriptionService $subscriptions,
        private readonly CouponService $coupons,
    ) {}

    /**
     * The packages for these ids, checked for the cart.
     *
     * @param  array<int, int|string>  $planIds
     * @return Collection<int, Plan>
     */
    public function plans(User $user, array $planIds): Collection
    {
        $ids = collect($planIds)->map(fn ($id) => (int) $id)->unique()->values();
        $plans = Plan::query()->whereIn('id', $ids)->get()->sortBy(fn (Plan $p) => $ids->search($p->id))->values();
        $fail = fn (string $message, string $code) => throw new ApiException(422, $message, $code);

        if ($plans->isEmpty() || $plans->count() !== $ids->count()) {
            $fail('Some packages in your cart are no longer available. Please remove them and try again.', 'cart_invalid');
        }
        if ($inactive = $plans->first(fn (Plan $p) => ! $p->is_active)) {
            $fail("{$inactive->name} is not available right now. Please remove it from your cart.", 'plan_inactive');
        }
        $courses = $plans->map(fn (Plan $p) => $p->class_id ? "class:{$p->class_id}" : "exam:{$p->entrance_exam_id}");
        if ($courses->unique()->count() !== $courses->count()) {
            $fail('Your cart has two packages for the same course. Keep only one of them.', 'cart_duplicate_course');
        }
        $current = $this->subscriptions->current($user);
        foreach ($plans as $plan) {
            $owned = $current->first(fn (Subscription $s) => $plan->class_id ? $s->class_id === $plan->class_id : $s->entrance_exam_id === $plan->entrance_exam_id);
            if (! $this->subscriptions->canReplaceWithPlan($owned, $plan)) {
                throw new ApiException(409, "You already have {$owned->plan_name} for this course. Remove {$plan->name} from your cart.", 'already_subscribed');
            }
        }

        return $plans;
    }

    /**
     * The cart priced: each package, the coupon (on the package it helps most) and the totals.
     *
     * @param  array<int, int|string>  $planIds
     * @return array{items: array<int, array{planId: string, name: string, listPrice: int, discount: int, finalPrice: int}>, subtotal: int, discount: int, total: int, coupon: array{code: string, description: ?string, planId: string}|null}
     */
    public function quote(User $user, array $planIds, ?string $couponCode = null): array
    {
        $plans = $this->plans($user, $planIds);
        $applied = filled($couponCode) ? $this->bestCoupon($user, $plans, (string) $couponCode) : null;

        $items = $plans->map(function (Plan $plan) use ($applied) {
            $discount = $applied && $applied['plan']->id === $plan->id ? $applied['discount'] : 0;

            return ['planId' => (string) $plan->id, 'name' => $plan->name, 'listPrice' => (int) $plan->price, 'discount' => $discount, 'finalPrice' => (int) $plan->price - $discount];
        })->values()->all();

        $subtotal = (int) $plans->sum('price');
        $discount = $applied['discount'] ?? 0;

        return [
            'items' => $items,
            'subtotal' => $subtotal,
            'discount' => $discount,
            'total' => $subtotal - $discount,
            'coupon' => $applied ? ['code' => $applied['coupon']->code, 'description' => $applied['coupon']->description, 'planId' => (string) $applied['plan']->id] : null,
        ];
    }

    /**
     * The package in the cart the coupon gives the biggest discount on. When it fits none of them,
     * the reason from the coupon check is returned to the student.
     *
     * @param  Collection<int, Plan>  $plans
     * @return array{coupon: Coupon, plan: Plan, discount: int}
     */
    public function bestCoupon(User $user, Collection $plans, string $code): array
    {
        $best = null;
        $lastError = null;
        foreach ($plans as $plan) {
            try {
                $q = $this->coupons->quote($code, $plan, $user);
            } catch (ApiException $e) {
                $lastError = $e;

                continue;
            }
            if (! $best || $q['discount'] > $best['discount']) {
                $best = ['coupon' => $q['coupon'], 'plan' => $plan, 'discount' => $q['discount']];
            }
        }

        if (! $best) {
            throw $lastError ?? new ApiException(422, 'This coupon code is not valid.', 'coupon_invalid', ['coupon' => ['This coupon code is not valid.']]);
        }

        return $best;
    }
}
