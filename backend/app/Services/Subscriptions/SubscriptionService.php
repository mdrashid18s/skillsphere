<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Models\Subscription;
use App\Models\Test;
use App\Models\User;
use App\Notifications\StudentMessage;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Free tests and exam-wise subscriptions.
 *
 *  - Every student gets `free_tests` (default 5) free tests on ONE track — class or entrance —
 *    whichever their first test was. The other track needs a plan. A test counts once started.
 *  - A plan is a package for one entrance exam or one class: a number of tests (+ notes etc.).
 *    Each test started with a package is linked to it; free tests are used first.
 */
class SubscriptionService
{
    public const DEFAULT_FREE_TESTS = 5;

    public function freeTestLimit(): int
    {
        return (int) PlatformSetting::get('free_tests', self::DEFAULT_FREE_TESTS);
    }

    /** The platform allowance plus the extra free tests this student earned by inviting friends. */
    public function freeTestLimitFor(User $user): int
    {
        return $this->freeTestLimit() + (int) $user->bonus_free_tests;
    }

    public function setFreeTestLimit(int $limit, int $adminId): int
    {
        PlatformSetting::put('free_tests', $limit, $adminId);

        return $limit;
    }

    /**
     * FREE tests started per track (tests taken with a package don't count).
     *
     * @return array{class: int, entrance: int}
     */
    public function testsStarted(User $user): array
    {
        $row = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_attempts.user_id', $user->id)->whereNull('test_attempts.subscription_id')
            ->selectRaw('SUM(CASE WHEN tests.class_id IS NOT NULL THEN 1 ELSE 0 END) AS class_tests, SUM(CASE WHEN tests.class_id IS NULL THEN 1 ELSE 0 END) AS entrance_tests')
            ->first();

        return ['class' => (int) ($row->class_tests ?? 0), 'entrance' => (int) ($row->entrance_tests ?? 0)];
    }

    /** Approved, unexpired packages that still have tests left. @return Collection<int, Subscription> */
    public function current(User $user): Collection
    {
        return Subscription::query()->where('user_id', $user->id)->current()->withCount('attempts')->orderBy('id')->get()
            ->filter(fn (Subscription $s) => $s->testsLeft() !== 0)->values();
    }

    /** The oldest usable package for this test's exam or class, if any. */
    public function covering(User $user, Test $test): ?Subscription
    {
        return $this->current($user)
            ->first(fn (Subscription $s) => $test->class_id ? $s->class_id === $test->class_id : $s->entrance_exam_id === $test->entrance_exam_id);
    }

    /** The track the free tests belong to: the track of the student's first test (null before any test). */
    public function freeTrack(User $user): ?string
    {
        $first = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_attempts.user_id', $user->id)->orderBy('test_attempts.id')->select('tests.class_id')->first();

        return $first ? ($first->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE) : null;
    }

    public function hasFreeTest(User $user, Test $test): bool
    {
        $track = $test->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE;
        $freeTrack = $this->freeTrack($user);

        return ($freeTrack === null || $freeTrack === $track) && $this->testsStarted($user)[$track] < $this->freeTestLimitFor($user);
    }

    public function canStart(User $user, Test $test): bool
    {
        return $this->hasFreeTest($user, $test) || $this->covering($user, $test) !== null;
    }

    /**
     * Decide what pays for this test: null = a free test, otherwise the package it uses up.
     * Free tests are used first. Throws 402 when neither is available.
     */
    public function authorizeStart(User $user, Test $test): ?Subscription
    {
        if ($this->hasFreeTest($user, $test)) {
            return null;
        }
        if ($package = $this->covering($user, $test)) {
            return $package;
        }

        $test->loadMissing('schoolClass', 'entranceExam');
        $scope = $test->schoolClass?->name ?? $test->entranceExam?->short_name ?? 'this exam';
        $track = $test->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE;
        $freeTrack = $this->freeTrack($user);
        $limit = $this->freeTestLimitFor($user);
        $plan = Plan::query()->where('is_active', true)
            ->when($test->class_id, fn ($q) => $q->where('class_id', $test->class_id), fn ($q) => $q->where('entrance_exam_id', $test->entrance_exam_id))
            ->value('id');

        $message = $freeTrack !== null && $freeTrack !== $track
            ? "Your {$limit} free tests are for {$freeTrack} tests. Get the {$scope} package to take {$track} tests."
            : "No tests left. Get the {$scope} package for more tests.";

        throw new ApiException(402, $message, 'subscription_required', ['planId' => [$plan ? (string) $plan : null]]);
    }

    public function assertCanStart(User $user, Test $test): void
    {
        $this->authorizeStart($user, $test);
    }

    /**
     * What the student can do right now.
     *
     * @return array<string, mixed>
     */
    public function summary(User $user): array
    {
        $limit = $this->freeTestLimitFor($user);
        $freeTrack = $this->freeTrack($user);
        $used = $freeTrack ? $this->testsStarted($user)[$freeTrack] : 0;

        return [
            'freeTestLimit' => $limit,
            // null until the first test; then "class" or "entrance" — the only track the free tests cover.
            'freeTrack' => $freeTrack,
            'freeUsed' => min($limit, $used),
            'freeRemaining' => max(0, $limit - $used),
            'active' => $this->current($user)->map(fn (Subscription $s) => $s->toApi())->values()->all(),
            'pending' => Subscription::query()->where('user_id', $user->id)->where('status', Subscription::PENDING)->latest('id')->get()->map(fn (Subscription $s) => $s->toApi())->values()->all(),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    public function plans(bool $onlyActive = true): array
    {
        return Plan::query()->with('schoolClass', 'entranceExam')->when($onlyActive, fn ($q) => $q->where('is_active', true))
            ->orderBy('sort_order')->orderBy('price')->get()->map(fn (Plan $p) => $p->toApi(forStudents: $onlyActive))->all();
    }

    /**
     * A student asks for a plan; the super admin approves it after receiving payment.
     * With a coupon the price is reduced; a coupon that makes it free activates the package at once.
     */
    public function request(User $user, Plan $plan, ?string $couponCode = null): Subscription
    {
        if (! $plan->is_active) {
            throw new ApiException(422, 'This plan is not available right now.', 'plan_inactive');
        }
        $quote = filled($couponCode) ? app(CouponService::class)->quote($couponCode, $plan, $user) : null;

        $subscription = DB::transaction(function () use ($user, $plan, $quote) {
            // One open request per exam/class: a new request for the same scope replaces the old one.
            Subscription::query()->where('user_id', $user->id)->where('status', Subscription::PENDING)
                ->where('class_id', $plan->class_id)->where('entrance_exam_id', $plan->entrance_exam_id)
                ->update(['status' => Subscription::CANCELLED, 'note' => 'Replaced by a newer request']);

            return Subscription::query()->create($this->fromPlan($user, $plan, $quote) + ['status' => Subscription::PENDING]);
        });

        return $quote && $quote['finalPrice'] === 0 ? $this->activate($subscription, null, "Free with coupon {$quote['coupon']->code}") : $subscription;
    }

    /** Approve a pending request. */
    public function approve(Subscription $subscription, User $admin, ?string $note = null): Subscription
    {
        if ($subscription->status !== Subscription::PENDING) {
            throw new ApiException(409, 'Only pending requests can be approved.', 'not_pending');
        }

        return $this->activate($subscription, $admin, $note);
    }

    /** Grant a subscription directly (e.g. paid offline), without a request from the student. */
    public function grant(User $student, Plan $plan, User $admin, ?int $days = null, ?string $note = null): Subscription
    {
        $subscription = new Subscription($this->fromPlan($student, $plan));
        if ($days) {
            $subscription->duration_days = $days;
        }

        return $this->activate($subscription, $admin, $note);
    }

    public function reject(Subscription $subscription, ?string $note = null): Subscription
    {
        if ($subscription->status !== Subscription::PENDING) {
            throw new ApiException(409, 'Only pending requests can be rejected.', 'not_pending');
        }
        $subscription->update(['status' => Subscription::REJECTED, 'note' => $note]);
        $subscription->user?->notify(new StudentMessage('package', "{$subscription->plan_name} request not approved", $note ?: 'Contact us if you have already paid.', '/subscription'));

        return $subscription;
    }

    public function cancel(Subscription $subscription, ?string $note = null): Subscription
    {
        if ($subscription->status !== Subscription::ACTIVE) {
            throw new ApiException(409, 'Only active subscriptions can be cancelled.', 'not_active');
        }
        $subscription->update(['status' => Subscription::CANCELLED, 'ends_at' => now(), 'note' => $note ?? $subscription->note]);

        return $subscription;
    }

    /**
     * Money returned to the student: the package stops at once and is left out of revenue.
     * Safe to call again (from the Razorpay webhook after a manual refund).
     */
    public function refund(Subscription $subscription, ?int $amount = null, ?string $refundId = null, ?string $note = null): Subscription
    {
        if ($subscription->refunded_at) {
            return $subscription;
        }
        if (! in_array($subscription->status, [Subscription::ACTIVE, Subscription::CANCELLED], true) || ! $subscription->starts_at) {
            throw new ApiException(409, 'Only a package that was started can be refunded.', 'not_refundable');
        }
        $amount = min($subscription->amount, $amount ?? $subscription->amount);
        $subscription->forceFill([
            'status' => Subscription::REFUNDED,
            'ends_at' => now(),
            'refunded_at' => now(),
            'refund_amount' => $amount,
            'refund_id' => $refundId,
            'note' => $note ?? $subscription->note,
        ])->save();
        $subscription->user?->notify(new StudentMessage('package', "{$subscription->plan_name} refunded", "₹{$amount} has been refunded. The package is now closed.", '/subscription'));

        return $subscription;
    }

    /**
     * @param  array{coupon: Coupon, listPrice: int, discount: int, finalPrice: int}|null  $quote
     * @return array<string, mixed>
     */
    private function fromPlan(User $user, Plan $plan, ?array $quote = null): array
    {
        return [
            'user_id' => $user->id,
            'plan_id' => $plan->id,
            'class_id' => $plan->class_id,
            'entrance_exam_id' => $plan->entrance_exam_id,
            'plan_name' => $plan->name,
            'amount' => $quote ? $quote['finalPrice'] : $plan->price,
            'list_price' => $plan->price,
            'coupon_id' => $quote ? $quote['coupon']->id : null,
            'coupon_code' => $quote ? $quote['coupon']->code : null,
            'test_count' => $plan->test_count,
            'features' => $plan->features,
            'duration_days' => $plan->duration_days,
        ];
    }

    /** Paid online: no admin approval needed. */
    public function activatePaid(Subscription $subscription): Subscription
    {
        return $this->activate($subscription, null, 'Paid online');
    }

    /** Packages start now; ends_at only when the package has a validity (duration_days). */
    private function activate(Subscription $subscription, ?User $admin, ?string $note): Subscription
    {
        $subscription->fill([
            'status' => Subscription::ACTIVE,
            'starts_at' => now(),
            'ends_at' => $subscription->duration_days ? now()->addDays($subscription->duration_days) : null,
            'approved_by' => $admin?->id,
            'note' => $note ?? $subscription->note,
        ])->save();

        if ($subscription->coupon_id) {
            Coupon::query()->whereKey($subscription->coupon_id)->increment('used_count');
        }
        $tests = $subscription->test_count ? "{$subscription->test_count} tests" : 'Unlimited tests';
        $subscription->user?->notify(new StudentMessage('package', "{$subscription->plan_name} package is active", "{$tests} are unlocked. Start a test whenever you are ready.", '/test/start'));

        return $subscription;
    }
}
