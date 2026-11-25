<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A discount code: a percentage or a flat amount off one package (or every package). */
class Coupon extends Model
{
    public const PERCENT = 'percent';

    public const FLAT = 'flat';

    protected $fillable = ['code', 'description', 'type', 'value', 'plan_id', 'max_uses', 'max_uses_per_student', 'used_count', 'starts_at', 'ends_at', 'is_active', 'created_by'];

    protected function casts(): array
    {
        return ['value' => 'integer', 'max_uses' => 'integer', 'max_uses_per_student' => 'integer', 'used_count' => 'integer', 'starts_at' => 'datetime', 'ends_at' => 'datetime', 'is_active' => 'boolean'];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    /** Rupees off this price (never more than the price). */
    public function discountOn(int $price): int
    {
        $off = $this->type === self::PERCENT ? (int) floor($price * min(100, $this->value) / 100) : $this->value;

        return max(0, min($price, $off));
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        return [
            'id' => (string) $this->id,
            'code' => $this->code,
            'description' => $this->description,
            'type' => $this->type,
            'value' => $this->value,
            'planId' => $this->plan_id ? (string) $this->plan_id : null,
            'planName' => $this->plan?->name,
            'maxUses' => $this->max_uses,
            'maxUsesPerStudent' => $this->max_uses_per_student,
            'usedCount' => $this->used_count,
            'startsAt' => $this->starts_at?->toIso8601String(),
            'endsAt' => $this->ends_at?->toIso8601String(),
            'isActive' => $this->is_active,
        ];
    }
}
