<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class TestAttempt extends Model
{
    public const IN_PROGRESS = 'in_progress';

    public const SUBMITTED = 'submitted';

    public const AUTO_SUBMITTED = 'auto_submitted';

    /** Auto-submit reasons (submit_reason). */
    public const REASON_TIME_UP = 'time_up';

    public const REASON_LEFT_WINDOW = 'left_window';

    protected $fillable = ['public_id', 'test_id', 'user_id', 'subscription_id', 'status', 'started_at', 'expires_at', 'submitted_at', 'difficulty_mix', 'engine_strategy', 'test_level', 'test_snapshot'];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'expires_at' => 'datetime',
            'submitted_at' => 'datetime',
            'flagged_reviewed_at' => 'datetime',
            'last_seen_at' => 'datetime',
            'difficulty_mix' => 'array',
            'test_snapshot' => 'array',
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

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function answers(): HasMany
    {
        return $this->hasMany(StudentAnswer::class)->orderBy('position');
    }

    public function result(): HasOne
    {
        return $this->hasOne(TestResult::class);
    }

    /** Points awarded for this test (Classes 1–8). */
    public function pointTransaction(): HasOne
    {
        return $this->hasOne(PointTransaction::class);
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

    /** Attempts where the student left the screen, triggered a focus warning, or exceeded warnings. */
    public function scopeFlagged(Builder $query): Builder
    {
        return $query->where(fn (Builder $w) => $w
            ->where('focus_losses', '>', 0)
            ->orWhere('submit_reason', self::REASON_LEFT_WINDOW)
            ->orWhereExists(fn ($e) => $e->select(DB::raw(1))
                ->from('test_attempt_events')
                ->whereColumn('test_attempt_events.test_attempt_id', 'test_attempts.id')
                ->whereIn('type', TestAttemptEvent::LEAVE_TYPES)));
    }

    /** Flagged attempts not yet opened/marked reviewed by an admin. */
    public function scopeUnreviewedFlagged(Builder $query): Builder
    {
        return $query->flagged()->whereNull('flagged_reviewed_at');
    }

    public function isFlagged(): bool
    {
        return $this->focus_losses > 0
            || $this->submit_reason === self::REASON_LEFT_WINDOW
            || TestAttemptEvent::query()
                ->where('test_attempt_id', $this->id)
                ->whereIn('type', TestAttemptEvent::LEAVE_TYPES)
                ->exists();
    }

    /** True once the server should auto-submit. */
    public function hasExpired(): bool
    {
        return now()->greaterThan($this->submitDeadline());
    }
}
