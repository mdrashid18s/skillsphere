<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

class TestAttempt extends Model
{
    public const IN_PROGRESS = 'in_progress';

    public const SUBMITTED = 'submitted';

    public const AUTO_SUBMITTED = 'auto_submitted';

    /** Auto-submit reasons (submit_reason). */
    public const REASON_TIME_UP = 'time_up';

    public const REASON_LEFT_WINDOW = 'left_window';

    protected $fillable = ['public_id', 'test_id', 'user_id', 'subscription_id', 'status', 'started_at', 'expires_at', 'submitted_at', 'difficulty_mix', 'engine_strategy'];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'submitted_at' => 'datetime',
            'last_seen_at' => 'datetime',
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

    /** Answers chosen up to here count: expires_at plus the configured grace (network latency). */
    public function answerDeadline(): Carbon
    {
        return $this->expires_at->copy()->addSeconds((int) config('testing.grace_seconds'));
    }

    /** True once the server clock has passed the answer deadline. */
    public function pastAnswerDeadline(): bool
    {
        return now()->greaterThan($this->answerDeadline());
    }

    /**
     * The student's device went quiet before the end (no contact in the last minute of the test):
     * it may be offline holding answers, so the attempt waits for it to reconnect.
     */
    public function wasOfflineAtEnd(): bool
    {
        $seen = $this->last_seen_at ?? $this->started_at;

        return $seen->lessThan($this->expires_at->copy()->subMinute());
    }

    /** When the server submits on its own: at the deadline, or after the offline window if the device was offline at the end. */
    public function submitDeadline(): Carbon
    {
        return $this->wasOfflineAtEnd()
            ? $this->expires_at->copy()->addMinutes((int) config('testing.offline_window_minutes'))
            : $this->answerDeadline();
    }

    /** True once the server should auto-submit. */
    public function hasExpired(): bool
    {
        return now()->greaterThan($this->submitDeadline());
    }
}
