<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Http\Controllers\ContactController;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Receipts for the packages a student bought. One receipt per payment: the packages paid together in one
 * Razorpay order share a receipt; a package approved by the admin (or made free by a coupon) has its own.
 * Only packages that were activated or paid have a receipt.
 */
class ReceiptService
{
    /**
     * The student's receipts, newest first (a short line each).
     *
     * @return array<int, array<string, mixed>>
     */
    public function list(User $user): array
    {
        return $this->receiptable($user)->orderByDesc('id')->get()
            ->groupBy(fn (Subscription $s) => $s->payment_order_id ?: "sub:{$s->id}")
            ->map(fn (Collection $group) => $this->summarise($group->sortBy('id')->values()))
            ->sortByDesc('issuedAt')->values()->all();
    }

    /**
     * The full receipt that includes this package (with the other packages of the same payment).
     *
     * @return array<string, mixed>
     */
    public function show(User $user, int $subscriptionId): array
    {
        $subscription = $this->receiptable($user)->whereKey($subscriptionId)->first();
        if (! $subscription) {
            throw new ApiException(404, 'Receipt not found.', 'not_found');
        }

        $group = $subscription->payment_order_id
            ? $this->receiptable($user)->where('payment_order_id', $subscription->payment_order_id)->orderBy('id')->get()
            : collect([$subscription]);
        $contact = ContactController::details();

        return [
            ...$this->summarise($group),
            'customer' => ['name' => $user->name, 'email' => $user->email, 'mobile' => $user->mobile],
            'seller' => ['name' => config('app.name'), 'email' => $contact['email'], 'phone' => $contact['phone'], 'address' => $contact['address']],
        ];
    }

    /** Activated or paid packages of the student. */
    private function receiptable(User $user): Builder
    {
        return Subscription::query()->where('user_id', $user->id)
            ->where(fn ($q) => $q->whereNotNull('starts_at')->orWhereNotNull('paid_at'));
    }

    /**
     * @param  Collection<int, Subscription>  $group  packages paid together, oldest first
     * @return array<string, mixed>
     */
    private function summarise(Collection $group): array
    {
        $first = $group->first();
        $issued = $group->max(fn (Subscription $s) => $s->paid_at ?? $s->starts_at ?? $s->created_at);
        $items = $group->map(fn (Subscription $s) => [
            'subscriptionId' => (string) $s->id,
            'name' => $s->plan_name,
            'course' => $this->courseName($s),
            'tests' => $s->test_count,
            'durationDays' => $s->duration_days,
            'listPrice' => (int) ($s->list_price ?? $s->amount),
            'discount' => max(0, (int) ($s->list_price ?? $s->amount) - (int) $s->amount),
            'amount' => (int) $s->amount,
            'couponCode' => $s->coupon_code,
        ])->values();
        $refunded = (int) $group->sum(fn (Subscription $s) => $s->refunded_at ? ($s->refund_amount ?? $s->amount) : 0);
        $total = (int) $items->sum('amount');

        return [
            'id' => (string) $first->id,
            'number' => sprintf('SS-%s-%06d', $first->created_at->format('Y'), $first->id),
            'issuedAt' => $issued?->toIso8601String(),
            'method' => $first->paid_at ? 'Online payment (Razorpay)' : ($total === 0 ? 'Free with coupon' : 'Paid to SkillSphere (approved by admin)'),
            'paymentId' => $first->payment_id,
            'orderId' => $first->payment_order_id,
            'items' => $items->all(),
            'subtotal' => (int) $items->sum('listPrice'),
            'discount' => (int) $items->sum('discount'),
            'total' => $total,
            'refunded' => $refunded ?: null,
            'status' => $refunded > 0 ? ($refunded >= $total ? 'refunded' : 'partly_refunded') : 'paid',
        ];
    }

    private function courseName(Subscription $s): ?string
    {
        if ($s->class_id) {
            return SchoolClass::query()->whereKey($s->class_id)->value('name');
        }

        return $s->entrance_exam_id ? EntranceExam::query()->whereKey($s->entrance_exam_id)->value('name') : null;
    }
}
