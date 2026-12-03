<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;

/** Checks a coupon code for a student and a package, and works out the price after it. */
class CouponService
{
    /** @return array{coupon: Coupon, listPrice: int, discount: int, finalPrice: int} */
    public function quote(string $code, Plan $plan, User $user): array
    {
        $coupon = $this->find($code, $plan, $user);
        $discount = $coupon->discountOn($plan->price);

        return ['coupon' => $coupon, 'listPrice' => $plan->price, 'discount' => $discount, 'finalPrice' => $plan->price - $discount];
    }

    public function find(string $code, Plan $plan, User $user): Coupon
    {
        $coupon = Coupon::query()->where('code', strtoupper(trim($code)))->first();
        $fail = fn (string $message) => throw new ApiException(422, $message, 'coupon_invalid', ['coupon' => [$message]]);

        if (! $coupon || ! $coupon->is_active) {
            $fail('This coupon code is not valid.');
        }
        if ($coupon->starts_at && $coupon->starts_at->isFuture()) {
            $fail('This coupon is not active yet.');
        }
        if ($coupon->ends_at && $coupon->ends_at->isPast()) {
            $fail('This coupon has expired.');
        }
        if ($coupon->plan_id && $coupon->plan_id !== $plan->id) {
            $for = Plan::query()->whereKey($coupon->plan_id)->value('name');
            $fail($for ? "This coupon works only on the {$for} package, not {$plan->name}." : "This coupon is not for the {$plan->name} package.");
        }
        if ($coupon->max_uses !== null && $coupon->used_count >= $coupon->max_uses) {
            $fail('This coupon has been used up.');
        }
        $mine = Subscription::query()->where('user_id', $user->id)->where('coupon_id', $coupon->id)->whereNotNull('starts_at')->count();
        if ($mine >= max(1, $coupon->max_uses_per_student)) {
            $fail('You have already used this coupon.');
        }

        return $coupon;
    }
}
