<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Jobs\AutoSubmitExpiredAttempt;
use App\Jobs\RecalculateDifficultyStats;
use App\Jobs\UpdatePerformanceAnalytics;
use App\Models\QuestionBookmark;
use App\Models\StudentAnswer;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use App\Notifications\TestResultNotification;
use App\Services\AdaptiveEngine\AdaptiveEngineService;
use App\Services\AdaptiveEngine\ScopeKey;
use App\Services\Scoring\ResultCalculator;
use App\Services\Subscriptions\SubscriptionService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Attempt lifecycle. All timing decisions use the server clock:
 *  - expires_at is fixed at start
 *  - saves after expires_at + grace are rejected and trigger auto-submission, except from a device
 *    that went offline before the end: it gets testing.offline_window_minutes to sync answers it
 *    recorded in time (see TestAttempt::submitDeadline())
 *  - a delayed queued job and a scheduled sweep auto-submit abandoned attempts
 */
class AttemptService
{
    public function __construct(
        private readonly TestGenerationService $generator,
        private readonly AdaptiveEngineService $engine,
        private readonly ResultCalculator $calculator,
        private readonly SubscriptionService $subscriptions,
        private readonly TestRules $rules,
        private readonly TestLogService $log,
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

            $this->log->record($attempt, 'started', [
                'test' => $test->title,
                'mode' => $test->mode ?? 'topic',
                'questions' => count($rows),
                'durationMinutes' => $test->duration_minutes,
                'paidWith' => $package ? 'package' : 'free',
            ]);

            AutoSubmitExpiredAttempt::dispatch($attempt->id)
                ->delay($attempt->expires_at->copy()->addSeconds((int) config('testing.grace_seconds') + 1))
                ->afterCommit();

            return $attempt;
        });
    }

    /**
     * Saves one answer. After the deadline (only possible while an offline device has its window),
     * an answer counts only if the device recorded it in time ($answeredAt, server-clock estimate);
     * other late answers are ignored.
     *
     * @return array{savedAt: string|null, serverNow: string, status: string, ignored?: bool}
     */
    public function saveAnswer(TestAttempt $attempt, int $questionId, ?string $displayKey, bool $marked, int $timeSpent, ?Carbon $answeredAt = null): array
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

        $late = $attempt->pastAnswerDeadline();
        if ($late && ! ($answeredAt && $answeredAt->betweenIncluded($attempt->started_at, $attempt->answerDeadline()))) {
            return ['savedAt' => null, 'serverNow' => now()->toIso8601String(), 'status' => $attempt->status, 'ignored' => true];
        }

        $label = $answer->storedLabelFor($displayKey);
        $changed = $answer->selected_label !== $label;
        $answer->update([
            'selected_label' => $label,
            'marked_for_review' => $marked,
            'visited' => true,
            'time_spent' => max($answer->time_spent, min($timeSpent, $attempt->test->duration_minutes * 60)),
            'answered_at' => $late ? $answeredAt : now(),
        ]);

        if ($late) {
            if ($changed) {
                TestAttempt::query()->whereKey($attempt->id)->where('late_answers', '<', 65000)->increment('late_answers');
            }
        } else {
            $this->markSeen($attempt);
        }

        return ['savedAt' => now()->toIso8601String(), 'serverNow' => now()->toIso8601String(), 'status' => $attempt->status];
    }

    /** The device is in contact before the deadline (so it isn't waiting offline at the end). */
    public function markSeen(TestAttempt $attempt): void
    {
        if ($attempt->isInProgress() && ! $attempt->pastAnswerDeadline()) {
            TestAttempt::query()->whereKey($attempt->id)->update(['last_seen_at' => now()]);
            $attempt->last_seen_at = now();
        }
    }

    /**
     * Ends the attempt and grades it. $leftWindow: the student left the test screen (tab/app switch),
     * which ends the test at once.
     */
    public function submit(TestAttempt $attempt, bool $auto = false, bool $leftWindow = false, bool $countLeave = true): TestResult
    {
        $justSubmitted = false;
        $result = DB::transaction(function () use ($attempt, $auto, $leftWindow, $countLeave, &$justSubmitted) {
            /** @var TestAttempt $locked */
            $locked = TestAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();
            if (! $locked->isInProgress()) {
                return $locked->result()->firstOrFail();
            }
            $justSubmitted = true;

            $now = now();
            $pastDeadline = $now->greaterThanOrEqualTo($locked->expires_at);
            $leftWindow = $leftWindow && ! $pastDeadline;
            $locked->forceFill([
                'status' => ($auto || $pastDeadline || $leftWindow) ? TestAttempt::AUTO_SUBMITTED : TestAttempt::SUBMITTED,
                'submitted_at' => $pastDeadline ? $locked->expires_at : $now,
                'submit_reason' => $leftWindow ? TestAttempt::REASON_LEFT_WINDOW : (($auto || $pastDeadline) ? TestAttempt::REASON_TIME_UP : null),
                // Leaving the screen is one more loss, unless it was already counted (server-side enforcement).
                'focus_losses' => $leftWindow && $countLeave ? min(65000, (int) $locked->focus_losses + 1) : $locked->focus_losses,
            ])->save();

            $graded = $this->calculator->grade($locked);
            self::saveReviewLaterQuestions($locked);

            $answers = $locked->answers()->toBase()->selectRaw('COUNT(*) AS total, SUM(CASE WHEN selected_label IS NULL THEN 0 ELSE 1 END) AS answered, SUM(CASE WHEN marked_for_review THEN 1 ELSE 0 END) AS marked')->reorder()->first();
            $this->log->record($locked, $locked->status === TestAttempt::AUTO_SUBMITTED ? 'auto_submitted' : 'submitted', [
                'reason' => $locked->submit_reason ?? 'manual',
                'answered' => (int) ($answers->answered ?? 0),
                'unanswered' => (int) ($answers->total ?? 0) - (int) ($answers->answered ?? 0),
                'marked' => (int) ($answers->marked ?? 0),
                'warnings' => (int) $locked->focus_losses,
                'score' => $graded->score,
                'accuracy' => $graded->accuracy,
            ]);

            return $graded;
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

    /** Questions marked "Review later" in the test go to the student's Saved questions (already saved ones stay as they are). */
    public static function saveReviewLaterQuestions(TestAttempt $attempt): int
    {
        $now = now();
        $rows = $attempt->answers()->where('marked_for_review', true)->pluck('question_id')
            ->map(fn (int $questionId) => ['user_id' => $attempt->user_id, 'question_id' => $questionId, 'created_at' => $now, 'updated_at' => $now])
            ->all();

        return $rows ? QuestionBookmark::query()->insertOrIgnore($rows) : 0;
    }

    /** The student's attempt history (AttemptListItem[]), newest first. */
    public function history(User $user, int $limit = 200, ?array $course = null): array
    {
        return $user->attempts()->with(['test.subject', 'result'])
            ->when($course, function ($q) use ($course) {
                [$isClass, $courseId] = $course;
                $q->whereHas('test', function ($tq) use ($isClass, $courseId) {
                    if ($isClass) {
                        $tq->where('class_id', $courseId);
                    } else {
                        $tq->where('entrance_exam_id', $courseId);
                    }
                });
            })
            ->latest('id')->limit($limit)->get()
            ->each(fn (TestAttempt $a) => $this->enforceExpiry($a) && $a->refresh()->load('result'))
            ->map(function (TestAttempt $a) {
                $maxScore = $a->test->total_questions * $a->test->marks_per_question;
                $score = $a->result?->score ?? 0;
                $percent = $maxScore > 0 ? round(max(0, $score) / $maxScore * 100, 1) : 0;

                return [
                    'id' => $a->public_id,
                    'title' => $a->test->title,
                    'subject' => $a->test->subject->name,
                    'category' => $a->test->class_id ? 'class' : 'entrance',
                    'mode' => $a->test->mode ?? 'topic',
                    'status' => $a->status,
                    'score' => $score,
                    'maxScore' => $maxScore,
                    'percent' => $percent,
                    'accuracy' => $a->result?->accuracy ?? 0,
                    'submittedAt' => $a->submitted_at?->toIso8601String(),
                    'startedAt' => $a->started_at->toIso8601String(),
                    'durationSeconds' => $a->result?->time_taken_seconds ?? 0,
                ];
            })->values()->all();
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
            $this->log->record($attempt, 'device_switched');
        }
    }

    /** The student left the test window (tab/app switch or full screen exit). Returns the new count. */
    public function recordFocusLoss(TestAttempt $attempt): int
    {
        if ($attempt->isInProgress() && ! $attempt->pastAnswerDeadline()) {
            TestAttempt::query()->whereKey($attempt->id)->where('focus_losses', '<', 65000)->increment('focus_losses');
            $this->markSeen($attempt);

            // The server enforces the screen lock too: past the course's warnings, the test ends here
            // even if the browser didn't submit it.
            $attempt->refresh()->loadMissing('test');
            $lock = $this->rules->integrity($attempt->test->class_id, $attempt->test->entrance_exam_id);
            $this->log->record($attempt, 'warning', ['count' => (int) $attempt->focus_losses, 'max' => (int) $lock['max_warnings']]);
            if ($lock['screen_lock'] && $attempt->focus_losses > $lock['max_warnings']) {
                $this->submit($attempt, true, true, countLeave: false);
            }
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
