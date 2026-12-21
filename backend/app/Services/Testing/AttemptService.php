<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Jobs\AutoSubmitExpiredAttempt;
use App\Jobs\RecalculateDifficultyStats;
use App\Jobs\UpdatePerformanceAnalytics;
use App\Models\Question;
use App\Models\QuestionOption;
use App\Models\StudentAnswer;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use App\Notifications\TestResultNotification;
use App\Services\AdaptiveEngine\AdaptiveEngineService;
use App\Services\AdaptiveEngine\ScopeKey;
use App\Services\Scoring\AnswerMarker;
use App\Services\Scoring\BadgeService;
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
        private readonly BadgeService $badges,
        private readonly PracticeLevelService $levels,
    ) {}

    public function active(User $user): ?TestAttempt
    {
        $attempt = $user->attempts()->where('status', TestAttempt::IN_PROGRESS)->latest('id')->first();
        if ($attempt && $this->enforceExpiry($attempt)) {
            return null;
        }

        return $attempt;
    }

    /**
     * There is no resuming a test: one still running when the student starts another was left
     * (tab closed, app killed, went back), so it ends now as "left the screen".
     */
    private function endAbandoned(User $user): void
    {
        if ($existing = $this->active($user)) {
            $this->submit($existing, true, true);
        }
    }

    public function startCurated(User $user, Test $test): TestAttempt
    {
        return DB::transaction(function () use ($user, $test) {
            User::query()->whereKey($user->id)->lockForUpdate()->first();

            $this->endAbandoned($user);

            $package = app(CentralizedTestService::class)->authorizeStudentStart($user, $test);
            $questions = $test->curatedQuestions()
                ->where('questions.status', 'active')
                ->orderByPivot('position')
                ->get();

            if ($questions->isEmpty()) {
                throw new ApiException(422, 'This test does not have any active questions yet.', 'empty_test_questions');
            }

            $counts = $questions->countBy('difficulty');
            $total = max(1, $questions->count());
            $mix = [
                'easy' => round(((int) ($counts['easy'] ?? 0)) / $total, 3),
                'medium' => round(((int) ($counts['medium'] ?? 0)) / $total, 3),
                'hard' => round(((int) ($counts['hard'] ?? 0)) / $total, 3),
            ];

            $now = now();
            $snapshot = [
                'title' => $test->title,
                'level' => $test->level,
                'duration_minutes' => (int) $test->duration_minutes,
                'marks_per_question' => (int) $test->marks_per_question,
                'negative_marks' => (int) $test->negative_marks,
                'total_questions' => $questions->count(),
                'access_type' => $test->access_type ?? Test::ACCESS_FREE,
            ];

            $attempt = TestAttempt::query()->create([
                'public_id' => (string) Str::uuid(),
                'test_id' => $test->id,
                'user_id' => $user->id,
                'subscription_id' => $package?->id,
                'status' => TestAttempt::IN_PROGRESS,
                'started_at' => $now,
                'expires_at' => $now->copy()->addMinutes($test->duration_minutes),
                'difficulty_mix' => $mix,
                'engine_strategy' => 'centralized',
                'test_level' => $test->level,
                'test_snapshot' => $snapshot,
            ]);
            $attempt->forceFill(['device_token_id' => self::deviceOf($user)])->save();

            // Every registered student receives the exact same questions, order and options (A, B, C… as written).
            $labels = self::optionLabelsOf($questions);
            $rows = $questions->values()->map(fn ($q, $i) => [
                'test_attempt_id' => $attempt->id,
                'question_id' => $q->id,
                'position' => $i + 1,
                'option_order' => json_encode($labels[$q->id]),
                'visited' => $i === 0,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all();
            StudentAnswer::query()->insert($rows);

            $this->log->record($attempt, 'started', [
                'test' => $test->title,
                'mode' => Test::MODE_CENTRALIZED,
                'level' => $test->level,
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

    public function start(User $user, array $selection): TestAttempt
    {
        return DB::transaction(function () use ($user, $selection) {
            // Serialise concurrent "start" requests for the same student.
            User::query()->whereKey($user->id)->lockForUpdate()->first();

            $this->endAbandoned($user);

            // The practice level comes from the student's marks: the highest one they have opened
            // (medium / hard open after > 75% at the level below in this subject).
            if (($selection['mode'] ?? null) === Test::MODE_PRACTICE) {
                $subjectId = (int) $selection['subject_id'];
                $selection['level'] ??= $this->levels->autoLevel($user, $subjectId, $this->generator->modesFor(Subject::query()->findOrFail($subjectId))['practice']['levels']);
                $this->levels->assertOpen($user, $subjectId, $selection['level']);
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

            // Each question's own options (2 to 6), in a shuffled order.
            $labels = self::optionLabelsOf($questions);
            $rows = $questions->values()->map(fn ($q, $i) => [
                'test_attempt_id' => $attempt->id,
                'question_id' => $q->id,
                'position' => $i + 1,
                'option_order' => json_encode(collect($labels[$q->id])->shuffle()->values()->all()),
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

        $displayKey = AnswerMarker::normalise($displayKey);
        if ($displayKey !== null && strlen($displayKey) > 1 && ! $answer->question()->first()?->isMultipleCorrect()) {
            throw new ApiException(422, 'Choose only one option for this question.', 'single_answer');
        }
        $label = $answer->storedLabelFor($displayKey);
        // A key this question doesn't have (e.g. "E" when it has four options).
        if ($displayKey !== null && $label === null) {
            throw new ApiException(422, 'That option is not part of this question.', 'invalid_option');
        }
        $changed = $answer->selected_label !== $label;
        $answer->update([
            'selected_label' => $label,
            // An answered question is simply answered: "review later" is only for unanswered ones.
            'marked_for_review' => $label === null && $marked,
            'visited' => true,
            'time_spent' => max($answer->time_spent, min($timeSpent, $attempt->test->duration_minutes * 60)),
            // A time-only save of a question still unanswered (moving past it) keeps its answer time.
            'answered_at' => $label === null && ! $changed ? $answer->answered_at : ($late ? $answeredAt : now()),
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
            // Points & badge (Classes 1–8): one award per test, in the same transaction as the result.
            $this->badges->award($locked, $graded);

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

    /** The student's attempt history (AttemptListItem[]), newest first. */
    public function history(User $user, int $limit = 200, ?array $course = null): array
    {
        return $user->attempts()->with(['test.subject', 'result'])
            ->when($course, function ($q) use ($course) {
                [$isClass, $courseId] = $course;
                $q->whereHas('test', function ($tq) use ($isClass, $courseId) {
                    $tq->where($isClass ? 'class_id' : 'entrance_exam_id', $courseId)
                        ->orWhere(fn ($g) => $g->where('is_admin_managed', true)->whereNull('class_id')->whereNull('entrance_exam_id'));
                });
            })
            ->latest('id')->limit($limit)->get()
            ->each(fn (TestAttempt $a) => $this->enforceExpiry($a) && $a->refresh()->load('result'))
            ->map(function (TestAttempt $a) {
                $snap = $a->test_snapshot ?? [];
                $qCount = (int) ($snap['total_questions'] ?? $a->test->total_questions);
                $marksPerQ = (int) ($snap['marks_per_question'] ?? $a->test->marks_per_question);
                $maxScore = $a->result?->max_score ?? ($qCount * $marksPerQ);
                $score = $a->result?->score ?? 0;
                $percent = $maxScore > 0 ? round(max(0, $score) / $maxScore * 100, 1) : 0;

                return [
                    'id' => $a->public_id,
                    'title' => (string) ($snap['title'] ?? $a->test->title),
                    'subject' => $a->test->subject?->name ?? 'General',
                    'category' => $a->test->class_id ? 'class' : 'entrance',
                    'mode' => $a->test->mode ?? 'topic',
                    'level' => $a->test_level ?? $a->test->level,
                    // The plan (subscription) the test was taken on; null = a free test.
                    'subscriptionId' => $a->subscription_id ? (string) $a->subscription_id : null,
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

    /**
     * Each question's option letters (A, B, C… — 2 to 6 of them), in one query. A question with no
     * options saved (should not happen) gets the usual four.
     *
     * @param  iterable<Question>  $questions
     * @return array<int, list<string>>
     */
    public static function optionLabelsOf(iterable $questions): array
    {
        $ids = collect($questions)->pluck('id')->all();
        $found = QuestionOption::query()->whereIn('question_id', $ids)->orderBy('label')->get(['question_id', 'label'])
            ->groupBy('question_id')->map(fn ($rows) => $rows->pluck('label')->values()->all());

        return collect($ids)->mapWithKeys(fn ($id) => [$id => $found->get($id) ?: Question::labelsFor(4)])->all();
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
        return DB::transaction(function () use ($attempt) {
            /** @var TestAttempt $locked */
            $locked = TestAttempt::query()->whereKey($attempt->id)->lockForUpdate()->firstOrFail();
            if (! $locked->isInProgress() || $locked->pastAnswerDeadline()) {
                return (int) $locked->focus_losses;
            }

            $locked->loadMissing('test');
            $lock = $this->rules->integrity($locked->test->class_id, $locked->test->entrance_exam_id);
            $max = (int) $lock['max_warnings'];

            if ($lock['screen_lock'] && $max > 0 && $locked->focus_losses >= $max) {
                $this->submit($locked, true, true, countLeave: false);

                return (int) $locked->focus_losses;
            }

            $next = min(65000, (int) $locked->focus_losses + 1);
            $locked->forceFill([
                'focus_losses' => $next,
                'last_seen_at' => now(),
            ])->save();

            // Reaching the course's max warnings (e.g. 3/3) ends the test right away on the server,
            // even if the browser didn't finish submitting.
            $this->log->record($locked, 'warning', ['count' => $next, 'max' => $max]);
            if ($lock['screen_lock'] && $next >= $max) {
                $this->submit($locked, true, true, countLeave: false);
            }

            return $next;
        });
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
