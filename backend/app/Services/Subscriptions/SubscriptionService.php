<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Coupon;
use App\Models\EntranceExam;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Plan;
use App\Models\PlatformSetting;
use App\Models\Profile;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\Test;
use App\Models\User;
use App\Notifications\StudentMessage;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Free tests and exam-wise subscriptions.
 *
 *  - Free tests are the ones the admin publishes as free for each class / exam (CentralizedTestService).
 *    Custom topic, practice and other generated tests always need a package.
 *  - A plan is a package for one entrance exam or one class: a number of tests (+ notes etc.).
 *    Each test started with a package is linked to it.
 */
class SubscriptionService
{
    public const DEFAULT_FREE_TESTS = 5;

    public function freeTestLimit(): int
    {
        return (int) PlatformSetting::get('free_tests', config('course_settings.free_test_limit', self::DEFAULT_FREE_TESTS));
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
     * FREE tests started (tests taken with a package don't count).
     *
     * @return array{class: int, entrance: int, total: int}
     */
    public function testsStarted(User $user): array
    {
        $row = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_attempts.user_id', $user->id)->whereNull('test_attempts.subscription_id')
            ->selectRaw('SUM(CASE WHEN tests.class_id IS NOT NULL THEN 1 ELSE 0 END) AS class_tests, SUM(CASE WHEN tests.class_id IS NULL THEN 1 ELSE 0 END) AS entrance_tests, COUNT(*) AS total_tests')
            ->first();

        return [
            'class' => (int) ($row->class_tests ?? 0),
            'entrance' => (int) ($row->entrance_tests ?? 0),
            'total' => (int) ($row->total_tests ?? 0),
        ];
    }

    /** Approved, unexpired packages that still have tests left. @return Collection<int, Subscription> */
    public function current(User $user): Collection
    {
        return Subscription::query()->where('user_id', $user->id)->current()->withCount('attempts')->orderBy('id')->get()
            ->filter(fn (Subscription $s) => $s->testsLeft() !== 0)->values();
    }

    /** The oldest usable package for this test's exam or class, if any (PYQ requires a PYQ-enabled tier). */
    public function covering(User $user, Test $test): ?Subscription
    {
        $matching = $this->current($user)
            ->filter(fn (Subscription $s) => $test->class_id ? $s->class_id === $test->class_id : $s->entrance_exam_id === $test->entrance_exam_id);

        if ($test->mode === Test::MODE_PYQ) {
            return $matching->first(fn (Subscription $s) => $s->includesPyq());
        }

        return $matching->first();
    }

    /** Basic package holders can upgrade to Intermediate / Advance (PYQ-enabled) for the same course. */
    public function canReplaceWithPlan(?Subscription $owned, Plan $plan): bool
    {
        return ! $owned || (! $owned->includesPyq() && $plan->includesPyq());
    }

    /** The track the free tests belong to: the track of the student's first test (null before any test). */
    public function freeTrack(User $user): ?string
    {
        $first = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_attempts.user_id', $user->id)->orderBy('test_attempts.id')->select('tests.class_id')->first();

        return $first ? ($first->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE) : null;
    }

    /** Custom topic, practice and other generated tests need a package for their course. */
    public function canStart(User $user, Test $test): bool
    {
        return $this->covering($user, $test) !== null;
    }

    /**
     * The package this generated (custom topic / practice / PYQ / paper) test uses up. These tests
     * are never free: free students take the free tests the admin publishes for their class
     * (CentralizedTestService). Throws 402 without a package for the course.
     */
    public function authorizeStart(User $user, Test $test): Subscription
    {
        // PYQs are included only in Intermediate and Advance packages (not Basic or free tests).
        if ($test->mode === Test::MODE_PYQ) {
            if ($package = $this->covering($user, $test)) {
                return $package;
            }
            $this->requirePackage(
                $test,
                'Previous Year Questions (PYQ) are included in %s Intermediate & Advance plans (not in Basic or free tests).',
                'pyq_requires_upgrade',
                onlyPyqPlans: true,
            );
        }
        // Practice papers (Set 1–10) are part of a package: free tests don't open them.
        if ($test->mode === Test::MODE_PAPER) {
            if ($package = $this->covering($user, $test)) {
                return $package;
            }
            $this->requirePackage($test, 'Practice papers come with the %s package. Subscribe to unlock them.', 'papers_require_subscription');
        }
        if ($package = $this->covering($user, $test)) {
            return $package;
        }

        $this->requirePackage($test, 'Custom topic & practice tests come with the %s package. Buy a plan to unlock them, or take the free tests listed under Free & Plan Tests.', 'subscription_required');
    }

    /** Refuse with 402, naming the course's package (and its id, so the app can open it). */
    private function requirePackage(Test $test, string $message, string $code, bool $onlyPyqPlans = false): never
    {
        $test->loadMissing('schoolClass', 'entranceExam');
        $scope = $test->schoolClass?->name ?? $test->entranceExam?->short_name ?? 'this exam';
        $plan = Plan::query()->where('is_active', true)
            ->when($test->class_id, fn ($q) => $q->where('class_id', $test->class_id), fn ($q) => $q->where('entrance_exam_id', $test->entrance_exam_id))
            ->when($onlyPyqPlans, fn ($q) => $q->where('includes_pyq', true))
            ->orderBy('price')->value('id');

        throw new ApiException(402, sprintf($message, $scope), $code, ['planId' => [$plan ? (string) $plan : null]]);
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
    public function summary(User $user, ?string $track = null): array
    {
        $limit = $this->freeTestLimitFor($user);
        $started = $this->testsStarted($user);
        $totalUsed = min($limit, $started['total']);
        $totalRemaining = max(0, $limit - $totalUsed);

        return [
            'freeTestLimit' => $limit,
            'freeTrack' => $this->freeTrack($user) ?? $track,
            'freeUsed' => $totalUsed,
            'freeRemaining' => $totalRemaining,
            'classFreeUsed' => $totalUsed,
            'classFreeRemaining' => $totalRemaining,
            'entranceFreeUsed' => $totalUsed,
            'entranceFreeRemaining' => $totalRemaining,
            'active' => $this->current($user)->map(fn (Subscription $s) => $s->toApi())->values()->all(),
            // Awaiting approval: manual requests, and online payments that got stuck (a payment exists but
            // isn't confirmed yet). An online order still in checkout, or abandoned, isn't listed.
            'pending' => Subscription::query()->where('user_id', $user->id)->where('status', Subscription::PENDING)
                ->where(fn ($q) => $q->whereNull('payment_order_id')->orWhereNotNull('payment_id'))
                ->latest('id')->get()->map(fn (Subscription $s) => $s->toApi())->values()->all(),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    public function plans(bool $onlyActive = true): array
    {
        return Plan::query()->with('schoolClass', 'entranceExam')
            ->when($onlyActive, fn ($q) => $q->where('is_active', true)->where(function ($sub) {
                $sub->whereNull('entrance_exam_id')
                    ->orWhereHas('entranceExam', fn ($eq) => $eq->where('is_active', true));
            }))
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
        // A course the student already has can't be requested again (except upgrading Basic → Intermediate/Advance).
        $owned = $this->current($user)->first(fn (Subscription $s) => $plan->class_id ? $s->class_id === $plan->class_id : $s->entrance_exam_id === $plan->entrance_exam_id);
        if (! $this->canReplaceWithPlan($owned, $plan)) {
            throw new ApiException(409, "You already have {$owned->plan_name} for this course.", 'already_subscribed');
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
        if ($subscription->payment_record_id && ($payment = Payment::query()->find($subscription->payment_record_id))) {
            if ($payment->status !== Payment::STATUS_REFUNDED) {
                $from = $payment->status;
                $payment->forceFill([
                    'status' => Payment::STATUS_REFUNDED,
                    'refund_amount_paise' => $amount * 100,
                    'razorpay_refund_id' => $refundId ?? $payment->razorpay_refund_id,
                    'refunded_at' => now(),
                ])->save();
                PaymentEvent::query()->create([
                    'payment_id' => $payment->id,
                    'event_type' => 'payment.refunded',
                    'from_status' => $from,
                    'to_status' => Payment::STATUS_REFUNDED,
                    'source' => 'admin_manual',
                    'message' => $note ?: "Refunded ₹{$amount}",
                    'created_at' => now(),
                ]);
            }
        }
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
            'includes_pyq' => $plan->includesPyq(),
        ];
    }

    /** Paid online: no admin approval needed. */
    public function activatePaid(Subscription $subscription): Subscription
    {
        return $this->activate($subscription, null, 'Paid online');
    }

    /**
     * The course chosen in My Profile decides what the portal shows, so a package bought for another
     * class or exam doesn't change it. Only when the profile has no class (for a class package) or no
     * exam (for an exam package) yet does the bought course fill it in.
     */
    public function syncProfileCourse(Subscription $subscription): void
    {
        $column = $subscription->class_id ? 'current_class' : 'target_exam';
        $value = $subscription->class_id
            ? SchoolClass::query()->whereKey($subscription->class_id)->value('level')
            : EntranceExam::query()->whereKey($subscription->entrance_exam_id)->value('short_name');
        $profile = Profile::query()->firstOrNew(['user_id' => $subscription->user_id]);
        if ($value === null || filled($profile->{$column})) {
            return;
        }

        $profile->forceFill([$column => $value])->save();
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
        if (! $subscription->payment_record_id && (int) $subscription->amount > 0) {
            $listPaise = (int) ($subscription->list_price ?? $subscription->amount) * 100;
            $paidPaise = (int) $subscription->amount * 100;
            $payment = Payment::query()->create([
                'user_id' => $subscription->user_id,
                'plan_id' => $subscription->plan_id,
                'subscription_id' => $subscription->id,
                'plan_name' => $subscription->plan_name,
                'provider' => $subscription->payment_provider === 'razorpay' ? Payment::PROVIDER_RAZORPAY : Payment::PROVIDER_MANUAL,
                'plan_price_paise' => $listPaise,
                'discount_paise' => max(0, $listPaise - $paidPaise),
                'amount_paise' => $paidPaise,
                'currency' => 'INR',
                'status' => Payment::STATUS_SUCCESS,
                'razorpay_order_id' => $subscription->payment_order_id,
                'razorpay_payment_id' => $subscription->payment_id,
                'paid_at' => $subscription->paid_at ?? now(),
            ]);
            $subscription->forceFill(['payment_record_id' => $payment->id])->save();
            PaymentEvent::query()->create([
                'payment_id' => $payment->id,
                'event_type' => $admin ? 'payment.manual_approved' : 'payment.activated',
                'from_status' => null,
                'to_status' => Payment::STATUS_SUCCESS,
                'source' => $admin ? 'admin_manual' : 'system',
                'message' => $note ?: "Plan {$subscription->plan_name} activated",
                'created_by' => $admin?->id,
                'created_at' => now(),
            ]);
        }
        $this->syncProfileCourse($subscription);
        $tests = $subscription->test_count ? "{$subscription->test_count} tests" : 'Unlimited tests';
        $subscription->user?->notify(new StudentMessage('package', "{$subscription->plan_name} package is active", "{$tests} are unlocked. Start a test whenever you are ready.", '/test/start'));

        return $subscription;
    }
}
