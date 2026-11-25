<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class TestAttempt extends Model
{
    public const IN_PROGRESS = 'in_progress';

    public const SUBMITTED = 'submitted';

    public const AUTO_SUBMITTED = 'auto_submitted';

    protected $fillable = ['public_id', 'test_id', 'user_id', 'subscription_id', 'status', 'started_at', 'expires_at', 'submitted_at', 'difficulty_mix', 'engine_strategy'];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'submitted_at' => 'datetime',
            'difficulty_mix' => 'array',
        ];
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    public function test(): BelongsTo
    {
        return $this->belongsTo(Test::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function answers(): HasMany
    {
        return $this->hasMany(StudentAnswer::class)->orderBy('position');
    }

    public function result(): HasOne
    {
        return $this->hasOne(TestResult::class);
    }

    public function isInProgress(): bool
    {
        return $this->status === self::IN_PROGRESS;
    }

    /** True once the server clock has passed expires_at plus the configured grace. */
    public function hasExpired(): bool
    {
        return now()->greaterThan($this->expires_at->copy()->addSeconds((int) config('testing.grace_seconds')));
    }
}
