<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Canonical payment transaction ledger. All monetary figures are stored strictly in integer paise.
 */
class Payment extends Model
{
    public const STATUS_PENDING = 'pending';

    public const STATUS_SUCCESS = 'success';

    public const STATUS_FAILED = 'failed';

    public const STATUS_REFUNDED = 'refunded';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_SUCCESS,
        self::STATUS_FAILED,
        self::STATUS_REFUNDED,
        self::STATUS_CANCELLED,
    ];

    public const PROVIDER_RAZORPAY = 'razorpay';

    public const PROVIDER_MANUAL = 'manual';

    protected $fillable = [
        'user_id',
        'plan_id',
        'subscription_id',
        'plan_name',
        'provider',
        'plan_price_paise',
        'discount_paise',
        'amount_paise',
        'refund_amount_paise',
        'currency',
        'status',
        'razorpay_order_id',
        'razorpay_payment_id',
        'razorpay_signature',
        'razorpay_refund_id',
        'payment_method',
        'failure_reason',
        'paid_at',
        'refunded_at',
        'last_synced_at',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'plan_price_paise' => 'integer',
            'discount_paise' => 'integer',
            'amount_paise' => 'integer',
            'refund_amount_paise' => 'integer',
            'paid_at' => 'datetime',
            'refunded_at' => 'datetime',
            'last_synced_at' => 'datetime',
            'metadata' => 'array',
        ];
    }

    public function scopeSuccessful(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_SUCCESS);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class, 'payment_record_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(PaymentEvent::class)->orderBy('id');
    }

    public function webhookEvents(): HasMany
    {
        return $this->hasMany(RazorpayWebhookEvent::class, 'razorpay_order_id', 'razorpay_order_id')->orderBy('id');
    }

    public function isFinalized(): bool
    {
        return in_array($this->status, [self::STATUS_SUCCESS, self::STATUS_FAILED, self::STATUS_REFUNDED, self::STATUS_CANCELLED], true);
    }
}
