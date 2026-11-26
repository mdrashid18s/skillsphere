<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Jobs\AutoSubmitExpiredAttempt;
use App\Jobs\RecalculateDifficultyStats;
use App\Jobs\UpdatePerformanceAnalytics;
use App\Models\StudentAnswer;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use App\Notifications\TestResultNotification;
use App\Services\AdaptiveEngine\AdaptiveEngineService;
use App\Services\AdaptiveEngine\ScopeKey;
use App\Services\Scoring\ResultCalculator;
use App\Services\Subscriptions\SubscriptionService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Attempt lifecycle. All timing decisions use the server clock:
 *  - expires_at is fixed at start
 *  - saves after expires_at + grace are rejected and trigger auto-submission
 *  - a delayed queued job and a scheduled sweep auto-submit abandoned attempts
 */
class AttemptService
{
    public function __construct(
        private readonly TestGenerationService $generator,
        private readonly AdaptiveEngineService $engine,
        private readonly ResultCalculator $calculator,
        private readonly SubscriptionService $subscriptions,
    ) {}

    public function active(User $user): ?TestAttempt
    {
        $attempt = $user->attempts()->where('status', TestAttempt::IN_PROGRESS)->latest('id')->first();
        if ($attempt && $this->enforceExpiry($attempt)) {
            return null;
        }

        return $attempt;
    }

    public function start(User $user, array $selection): TestAttempt
    {
        return DB::transaction(function () use ($user, $selection) {
            // Serialise concurrent "start" requests for the same student.
            User::query()->whereKey($user->id)->lockForUpdate()->first();

            if ($existing = $this->active($user)) {
                throw new ApiException(409, 'You already have a test in progress.', 'attempt_in_progress', ['attemptId' => [$existing->public_id]]);
            }

            $test = $this->generator->resolveTest($selection);
            // A free test, or one test from the student's package for this exam/class.
            $package = $this->subscriptions->authorizeStart($user, $test);
            $mix = $this->engine->mixFor($test, $user);
            $questions = $this->generator->buildPaper($test, $user, $mix);

            $now = now();
            $attempt = TestAttempt::query()->create([
                'public_id' => (string) Str::uuid(),
                'test_id' => $test->id,
                'user_id' => $user->id,
                'subscription_id' => $package?->id,
                'status' => TestAttempt::IN_PROGRESS,
                'started_at' => $now,
                'expires_at' => $now->copy()->addMinutes($test->duration_minutes),
                'difficulty_mix' => $mix,
                'engine_strategy' => $this->engine->strategy()->name(),
            ]);
            $attempt->forceFill(['device_token_id' => self::deviceOf($user)])->save();

            $rows = $questions->values()->map(fn ($q, $i) => [
                'test_attempt_id' => $attempt->id,
                'question_id' => $q->id,
                'position' => $i + 1,
                'option_order' => json_encode(collect(['A', 'B', 'C', 'D'])->shuffle()->values()->all()),
                'visited' => $i === 0,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all();
            StudentAnswer::query()->insert($rows);

            AutoSubmitExpiredAttempt::dispatch($attempt->id)
                ->delay($attempt->expires_at->copy()->addSeconds((int) config('testing.grace_seconds') + 1))
                ->afterCommit();

            return $attempt;
        });
    }

    /** @return array{savedAt: string, serverNow: string, status: string} */
    public function saveAnswer(TestAttempt $attempt, int $questionId, ?string $displayKey, bool $marked, int $timeSpent): array
    {
        if ($attempt->isInProgress() && $this->enforceExpiry($attempt)) {
            $attempt->refresh();
        }
        if (! $attempt->isInProgress()) {
            return ['savedAt' => optional($attempt->submitted_at)->toIso8601String(), 'serverNow' => now()->toIso8601String(), 'status' => $attempt->status];
        }

        $answer = $attempt->answers()->where('question_id', $questionId)->first();
        if (! $answer) {
            throw new ApiException(422, 'Question does not belong to this attempt.', 'invalid_question');
        }

        $answer->update([
            'selected_label' => $answer->storedLabelFor($displayKey),
            'marked_for_review' => $marked,
            'visited' => true,
            'time_spent' => max($answer->time_spent, min($timeSpent, $attempt->test->duration_minutes * 60)),
            'answered_at' => now(),
        ]);

        return ['savedAt' => now()->toIso8601String(), 'serverNow' => now()->toIso8601String(), 'status' => $attempt->status];
    }

    public function submit(TestAttempt $attempt, bool $auto = false): TestResult
    {
        $justSubmitted = false;
        $result = DB::transaction(function () use ($attempt, $auto, &$justSubmitted) {
            /** @var TestAttempt $locked */
            $locked = TestAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();
            if (! $locked->isInProgress()) {
                return $locked->result()->firstOrFail();
            }
            $justSubmitted = true;

            $now = now();
            $pastDeadline = $now->greaterThanOrEqualTo($locked->expires_at);
            $locked->forceFill([
                'status' => ($auto || $pastDeadline) ? TestAttempt::AUTO_SUBMITTED : TestAttempt::SUBMITTED,
                'submitted_at' => $pastDeadline ? $locked->expires_at : $now,
            ])->save();

            return $this->calculator->grade($locked);
        });

        $attempt->refresh();
        // A repeated submit (retry, auto-submit racing a manual one) returns the same result and does nothing else.
        if (! $justSubmitted) {
            return $result;
        }
        RecalculateDifficultyStats::dispatch(ScopeKey::fromTest($attempt->test))->afterCommit();
        UpdatePerformanceAnalytics::dispatch($attempt->id)->afterCommit();

        // Result email, unless the student turned it off in Settings.
        $student = $attempt->user()->with('profile')->first();
        if ($student && $student->role === User::ROLE_STUDENT && ($student->profile?->notify_results ?? true)) {
            $student->notify(new TestResultNotification($attempt->id));
        }

        return $result;
    }

    /** The student's attempt history (AttemptListItem[]), newest first. */
    public function history(User $user, int $limit = 200): array
    {
        return $user->attempts()->with(['test.subject', 'result'])->latest('id')->limit($limit)->get()
            ->each(fn (TestAttempt $a) => $this->enforceExpiry($a) && $a->refresh()->load('result'))
            ->map(fn (TestAttempt $a) => [
                'id' => $a->public_id,
                'title' => $a->test->title,
                'subject' => $a->test->subject->name,
                'category' => $a->test->class_id ? 'class' : 'entrance',
                'mode' => $a->test->mode ?? 'topic',
                'status' => $a->status,
                'score' => $a->result?->score ?? 0,
                'maxScore' => $a->test->total_questions * $a->test->marks_per_question,
                'accuracy' => $a->result?->accuracy ?? 0,
                'submittedAt' => $a->submitted_at?->toIso8601String(),
                'startedAt' => $a->started_at->toIso8601String(),
                'durationSeconds' => $a->result?->time_taken_seconds ?? 0,
            ])->values()->all();
    }

    /** The id of the sign-in (Sanctum token) making this request, if any. */
    public static function deviceOf(User $user): ?int
    {
        $token = $user->currentAccessToken();

        return $token instanceof PersonalAccessToken ? (int) $token->getKey() : null;
    }

    /** True when the test is running on another sign-in (another phone / browser) of the same account. */
    public static function onOtherDevice(TestAttempt $attempt, User $user): bool
    {
        $here = self::deviceOf($user);

        return $attempt->isInProgress() && $attempt->device_token_id !== null && $here !== null && (int) $attempt->device_token_id !== $here;
    }

    /** Refuse answers / submit from a second device; the student can move the test with continueHere(). */
    public function assertSameDevice(TestAttempt $attempt, User $user): void
    {
        if (self::onOtherDevice($attempt, $user)) {
            throw new ApiException(409, 'This test is open on another device. Continue it here to answer from this device.', 'attempt_other_device');
        }
    }

    /** Move a running test to the current device (the other one can no longer answer). */
    public function continueHere(TestAttempt $attempt, User $user): void
    {
        if ($attempt->isInProgress()) {
            $attempt->forceFill(['device_token_id' => self::deviceOf($user)])->save();
        }
    }

    /** The student left the test window (tab/app switch or full screen exit). Returns the new count. */
    public function recordFocusLoss(TestAttempt $attempt): int
    {
        if ($attempt->isInProgress() && ! $attempt->hasExpired()) {
            TestAttempt::query()->whereKey($attempt->id)->where('focus_losses', '<', 65000)->increment('focus_losses');
        }

        return (int) $attempt->fresh()->focus_losses;
    }

    /** Auto-submit if the deadline (plus grace) has passed. Returns true if it did. */
    public function enforceExpiry(TestAttempt $attempt): bool
    {
        if ($attempt->isInProgress() && $attempt->hasExpired()) {
            $this->submit($attempt, true);

            return true;
        }

        return false;
    }
}
