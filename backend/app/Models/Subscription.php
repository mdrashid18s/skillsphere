<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A student's test package for one exam or class. A student requests a plan (pending); the super admin
 * approves it (active), rejects it, or grants one directly. Each test started with the package is linked
 * to it (test_attempts.subscription_id); the package is used up when test_count tests have been started.
 * ends_at is optional validity (null = no expiry).
 */
class Subscription extends Model
{
    public const PENDING = 'pending';

    public const ACTIVE = 'active';

    public const REJECTED = 'rejected';

    public const CANCELLED = 'cancelled';

    /** Money returned: the package stopped and is left out of revenue. */
    public const REFUNDED = 'refunded';

    protected $fillable = [
        'user_id', 'plan_id', 'class_id', 'entrance_exam_id', 'plan_name', 'amount', 'test_count', 'features',
        'duration_days', 'includes_pyq', 'status', 'starts_at', 'ends_at', 'note', 'approved_by',
        'coupon_id', 'coupon_code', 'list_price', 'payment_provider', 'payment_order_id', 'payment_id',
        'paid_at', 'refunded_at', 'refund_amount', 'refund_id', 'payment_record_id',
    ];

    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'paid_at' => 'datetime', 'refunded_at' => 'datetime', 'refund_amount' => 'integer', 'list_price' => 'integer', 'amount' => 'integer', 'test_count' => 'integer', 'features' => 'array', 'duration_days' => 'integer', 'includes_pyq' => 'boolean'];
    }

    /** Whether this package unlocks Previous Year Questions (Intermediate / Advance = true, Basic = false). */
    public function includesPyq(): bool
    {
        if ($this->includes_pyq !== null) {
            return (bool) $this->includes_pyq;
        }

        return ! str_ends_with(strtolower((string) $this->plan_name), ' basic');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function paymentRecord(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_record_id');
    }

    /** Tests started with this package. */
    public function attempts(): HasMany
    {
        return $this->hasMany(TestAttempt::class);
    }

    /** Approved and not expired (it may still be used up — see testsLeft()). */
    public function scopeCurrent(Builder $query): Builder
    {
        return $query->where('status', self::ACTIVE)->where('starts_at', '<=', now())
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', now()));
    }

    public function testsUsed(): int
    {
        return (int) ($this->attempts_count ?? $this->attempts()->count());
    }

    /** null = unlimited. */
    public function testsLeft(): ?int
    {
        return $this->test_count === null ? null : max(0, $this->test_count - $this->testsUsed());
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        $left = $this->testsLeft();
        $status = $this->status;
        if ($status === self::ACTIVE && $this->ends_at?->isPast()) {
            $status = 'expired';
        } elseif ($status === self::ACTIVE && $left === 0) {
            $status = 'used_up';
        }

        return [
            'id' => (string) $this->id,
            'planId' => $this->plan_id ? (string) $this->plan_id : null,
            'planName' => $this->plan_name,
            'category' => $this->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE,
            'classId' => $this->class_id ? (string) $this->class_id : null,
            'examId' => $this->entrance_exam_id ? (string) $this->entrance_exam_id : null,
            'amount' => $this->amount,
            'testCount' => $this->test_count,
            'testsUsed' => $this->testsUsed(),
            'testsLeft' => $left,
            'features' => array_values($this->features ?? []),
            'durationDays' => $this->duration_days,
            'includesPyq' => $this->includesPyq(),
            'status' => $status,
            'startsAt' => $this->starts_at?->toIso8601String(),
            'endsAt' => $this->ends_at?->toIso8601String(),
            'note' => $this->note,
            'paidOnline' => $this->paid_at !== null,
            // Pending only: "payment" = an online payment is stuck waiting for confirmation; "approval" = a manual request.
            'awaiting' => $this->status === self::PENDING ? ($this->payment_order_id ? 'payment' : 'approval') : null,
            'listPrice' => $this->list_price,
            'couponCode' => $this->coupon_code,
            'refundedAt' => $this->refunded_at?->toIso8601String(),
            'refundAmount' => $this->refund_amount,
            'paymentId' => $this->payment_id,
            'paidAt' => $this->paid_at?->toIso8601String(),
            'createdAt' => $this->created_at->toIso8601String(),
        ];
    }
}
