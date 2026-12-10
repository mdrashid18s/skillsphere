<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Http\Resources\AttemptResource;
use App\Models\Category;
use App\Models\Plan;
use App\Models\Question;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\TestQuestion;
use App\Models\Topic;
use App\Models\User;
use App\Services\Scoring\OverallRankingService;
use App\Services\Scoring\ProgressService;
use App\Services\Subscriptions\SubscriptionService;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Centralized Admin-Controlled Test Management & Student Access:
 *  - Admin creates curated tests (draft -> published -> unpublished) picking ordered questions from the Question Bank.
 *  - Free tests are automatically visible/accessible to registered students within Admin-configured limits.
 *  - Paid tests are accessible only when the student owns an active, unexpired subscription whose plan includes the test.
 *  - Every student receives the exact same questions, order, marking rules and difficulty level for a test.
 */
class CentralizedTestService
{
    public function __construct(
        private readonly SubscriptionService $subscriptions,
        private readonly ProgressService $progress,
    ) {}

    /**
     * List centralized published tests for a student, separated into Free Tests and Paid Plan Tests
     * with live access status (`available`, `in_progress`, `completed`, `locked`, `expired`, `upcoming`).
     *
     * @return array<string, mixed>
     */
    public function catalogForStudent(User $user): array
    {
        $course = $this->progress->courseFor($user);
        $activeSubs = $this->subscriptions->current($user);
        $allSubs = Subscription::query()
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->get();

        $activePlanIds = $activeSubs->pluck('plan_id')->filter()->unique()->values()->all();
        $expiredPlanIds = $allSubs
            ->filter(fn (Subscription $s) => $s->status === Subscription::ACTIVE && ($s->ends_at?->isPast() || false))
            ->pluck('plan_id')
            ->filter()
            ->unique()
            ->values()
            ->all();

        $tests = Test::query()
            ->adminManaged()
            ->published()
            ->with(['schoolClass', 'entranceExam', 'subject', 'plans:id,name,price,category,class_id,entrance_exam_id,duration_days,test_count'])
            ->withCount('testQuestions')
            ->where(function ($q) use ($course, $activePlanIds, $expiredPlanIds) {
                // Global tests (null course) are shared with every registered student across the platform.
                $q->where(fn ($g) => $g->whereNull('class_id')->whereNull('entrance_exam_id'));
                if ($course) {
                    [$isClass, $courseId] = $course;
                    $q->orWhere($isClass ? 'class_id' : 'entrance_exam_id', $courseId);
                }
                if ($activePlanIds !== [] || $expiredPlanIds !== []) {
                    $ids = array_values(array_unique(array_merge($activePlanIds, $expiredPlanIds)));
                    $q->orWhereHas('plans', fn ($pq) => $pq->whereIn('plans.id', $ids));
                }
            })
            ->orderByRaw("CASE WHEN access_type = 'free' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->get();

        $testIds = $tests->modelKeys();
        $attemptsByTest = $testIds === []
            ? collect()
            : TestAttempt::query()
                ->where('user_id', $user->id)
                ->whereIn('test_id', $testIds)
                ->with('result')
                ->orderByDesc('id')
                ->get()
                ->groupBy('test_id');

        $subjectLookup = $this->subjectNameMap($tests);
        $suggestedPlans = $this->suggestedPlansFor($course);

        $freeTests = [];
        $paidTests = [];

        foreach ($tests as $test) {
            $item = $this->presentForStudent(
                $test,
                $attemptsByTest->get($test->id, collect()),
                $activeSubs,
                $expiredPlanIds,
                $subjectLookup,
            );
            if ($test->isFree()) {
                $freeTests[] = $item;
            } else {
                $paidTests[] = $item;
            }
        }

        return [
            'freeTests' => $freeTests,
            'paidTests' => $paidTests,
            'suggestedPlans' => $suggestedPlans,
            'summary' => [
                'freeTotal' => count($freeTests),
                'freeAvailable' => count(array_filter($freeTests, fn ($t) => in_array($t['studentStatus'], ['available', 'in_progress'], true))),
                'freeCompleted' => count(array_filter($freeTests, fn ($t) => $t['completedCount'] > 0)),
                'paidTotal' => count($paidTests),
                'paidUnlocked' => count(array_filter($paidTests, fn ($t) => in_array($t['studentStatus'], ['available', 'in_progress', 'completed'], true))),
                'paidLocked' => count(array_filter($paidTests, fn ($t) => $t['studentStatus'] === 'locked')),
                'paidExpired' => count(array_filter($paidTests, fn ($t) => $t['studentStatus'] === 'expired')),
            ],
        ];
    }

    /**
     * Authorize a student to start one centralized Admin-managed test.
     * Returns null for free tests or the active Subscription covering a paid test.
     */
    public function authorizeStudentStart(User $user, Test $test): ?Subscription
    {
        if (! $test->is_admin_managed || ! $test->isPublished()) {
            throw new ApiException(404, 'This test is not available right now.', 'test_unavailable');
        }

        if ($test->isBeforeWindow()) {
            throw new ApiException(403, 'This test is scheduled to open later.', 'test_not_open_yet');
        }
        if ($test->isExpiredWindow()) {
            throw new ApiException(403, 'This test availability window has expired.', 'test_expired');
        }

        $usedAttempts = TestAttempt::query()
            ->where('user_id', $user->id)
            ->where('test_id', $test->id)
            ->whereIn('status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED])
            ->count();

        if ($test->isFree()) {
            if ($test->max_attempts !== null && $usedAttempts >= $test->max_attempts) {
                throw new ApiException(
                    402,
                    "You have already completed this free test ({$usedAttempts}/{$test->max_attempts} attempts). Explore our paid plans to unlock more tests.",
                    'free_test_limit_reached',
                );
            }

            return null;
        }

        $test->loadMissing('plans');
        $assignedPlanIds = $test->plans->pluck('id')->all();
        if ($assignedPlanIds === []) {
            throw new ApiException(403, 'This paid test is not assigned to any active plan yet.', 'plan_required');
        }

        // Strict active, unexpired, non-exhausted subscription check.
        $sub = $this->subscriptions->current($user)
            ->first(fn (Subscription $s) => $s->plan_id !== null && in_array((int) $s->plan_id, $assignedPlanIds, true));

        if (! $sub) {
            $hadExpired = Subscription::query()
                ->where('user_id', $user->id)
                ->whereIn('plan_id', $assignedPlanIds)
                ->where('status', Subscription::ACTIVE)
                ->whereNotNull('ends_at')
                ->where('ends_at', '<=', now())
                ->exists();

            if ($hadExpired) {
                throw new ApiException(402, 'Your paid plan subscription for this test has expired. Renew a plan to regain access.', 'subscription_expired');
            }

            $planNames = $test->plans->pluck('name')->implode(', ');
            throw new ApiException(402, "This test is included in {$planNames}. Upgrade to an eligible plan to start it.", 'plan_required');
        }

        if ($test->max_attempts !== null && $usedAttempts >= $test->max_attempts) {
            throw new ApiException(
                403,
                "You have used all {$test->max_attempts} allowed attempts for this test.",
                'attempt_limit_reached',
            );
        }

        return $sub;
    }

    /**
     * Test-wise leaderboard: ranks students who validly submitted THIS exact test (`test_id`).
     * Both free and paid students compete together fairly on their best valid submitted score.
     *
     * @return array<string, mixed>
     */
    public function leaderboard(Test $test, ?User $viewer = null): array
    {
        $rows = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->leftJoin('profiles', 'profiles.user_id', '=', 'users.id')
            ->where('test_attempts.test_id', $test->id)
            ->whereIn('test_attempts.status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED])
            ->where('users.role', User::ROLE_STUDENT)
            ->where('users.status', '!=', 'suspended')
            ->orderBy('test_results.id')
            ->get([
                'test_results.id AS result_id',
                'test_results.user_id',
                'test_results.score',
                'test_results.max_score',
                'test_results.correct',
                'test_results.incorrect',
                'test_results.unattempted',
                'test_results.accuracy',
                'test_results.time_taken_seconds',
                'test_attempts.submitted_at',
                'test_attempts.subscription_id',
                'test_attempts.public_id',
                'users.name',
                'profiles.avatar_url',
                'profiles.city',
            ]);

        // Keep each student's best valid submitted attempt for this test.
        $bestByStudent = [];
        foreach ($rows as $r) {
            $uid = (int) $r->user_id;
            $score = (float) $r->score;
            $acc = (float) $r->accuracy;
            $time = (int) $r->time_taken_seconds;
            $curr = $bestByStudent[$uid] ?? null;

            $better = $curr === null
                || $score > $curr['score']
                || ($score === $curr['score'] && $acc > $curr['accuracy'])
                || ($score === $curr['score'] && $acc === $curr['accuracy'] && $time < $curr['timeTakenSeconds']);

            if ($better) {
                $maxScore = max(1, (int) $r->max_score);
                $bestByStudent[$uid] = [
                    'userId' => $uid,
                    'attemptId' => $r->public_id,
                    'name' => OverallRankingService::displayName((string) $r->name),
                    'avatarUrl' => $r->avatar_url,
                    'city' => $r->city,
                    'score' => (int) $r->score,
                    'maxScore' => $maxScore,
                    'percentage' => round(max(0.0, $score) * 100 / $maxScore, 1),
                    'correct' => (int) $r->correct,
                    'incorrect' => (int) $r->incorrect,
                    'unattempted' => (int) $r->unattempted,
                    'accuracy' => round($acc, 1),
                    'timeTakenSeconds' => $time,
                    'submittedAt' => $r->submitted_at ? (string) $r->submitted_at : null,
                    'accessUsed' => $r->subscription_id ? 'plan' : 'free',
                    'resultId' => (int) $r->result_id,
                ];
            }
        }

        $ranked = array_values($bestByStudent);
        usort($ranked, function (array $a, array $b) {
            return [$b['score'], $b['accuracy'], -$b['timeTakenSeconds'], -$b['resultId']]
                <=> [$a['score'], $a['accuracy'], -$a['timeTakenSeconds'], -$a['resultId']];
        });

        $prevKey = null;
        $prevRank = 0;
        foreach ($ranked as $i => &$row) {
            $key = [$row['score'], $row['accuracy'], $row['timeTakenSeconds']];
            $row['rank'] = ($prevKey === $key) ? $prevRank : ($i + 1);
            $prevKey = $key;
            $prevRank = $row['rank'];
            $row['isMe'] = $viewer ? $row['userId'] === $viewer->id : false;
            unset($row['resultId']);
        }
        unset($row);

        $me = $viewer ? collect($ranked)->firstWhere('isMe', true) : null;

        return [
            'test' => [
                'id' => (string) $test->id,
                'title' => $test->title,
                'level' => $test->level ?? Test::LEVEL_EASY,
                'accessType' => $test->access_type ?? Test::ACCESS_FREE,
                'totalQuestions' => (int) $test->total_questions,
                'maxScore' => (int) $test->total_questions * (int) $test->marks_per_question,
            ],
            'participants' => count($ranked),
            'me' => $me,
            'rows' => array_map(function (array $r) {
                unset($r['userId']);

                return $r;
            }, array_slice($ranked, 0, 200)),
        ];
    }

    // ------------------------------------------------------------------ Admin Operations

    /**
     * List all admin-managed tests with summary counts & participation stats.
     *
     * @return list<array<string, mixed>>
     */
    public function adminList(?string $status = null, ?string $accessType = null, ?string $level = null, ?string $search = null): array
    {
        $tests = Test::query()
            ->adminManaged()
            ->with(['schoolClass', 'entranceExam', 'subject', 'plans:id,name,price', 'creator:id,name'])
            ->withCount([
                'testQuestions',
                'attempts as total_attempts_count',
                'attempts as submitted_attempts_count' => fn ($q) => $q->whereIn('status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED]),
            ])
            ->when($status && $status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($accessType && $accessType !== 'all', fn ($q) => $q->where('access_type', $accessType))
            ->when($level && $level !== 'all', fn ($q) => $q->where('level', $level))
            ->when($search, function ($q) use ($search) {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $q->where(fn ($w) => $w->where('title', 'like', $like)->orWhere('description', 'like', $like));
            })
            ->latest('id')
            ->get();

        $avgByTest = $tests->isEmpty()
            ? collect()
            : DB::table('test_results')
                ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
                ->whereIn('test_attempts.test_id', $tests->modelKeys())
                ->groupBy('test_attempts.test_id')
                ->selectRaw('test_attempts.test_id, AVG(test_results.score) AS avg_score, AVG(test_results.accuracy) AS avg_acc')
                ->get()
                ->keyBy('test_id');

        $subjectLookup = $this->subjectNameMap($tests);

        return $tests->map(function (Test $t) use ($avgByTest, $subjectLookup) {
            $stat = $avgByTest->get($t->id);

            return $this->presentAdminSummary($t, $subjectLookup, $stat);
        })->all();
    }

    /** Detailed view for Admin: test metadata, ordered questions, plans, completion statistics, participation & rankings. */
    public function adminShow(Test $test): array
    {
        if (! $test->is_admin_managed) {
            throw new ApiException(404, 'Managed test not found.', 'not_found');
        }

        $test->load([
            'schoolClass',
            'entranceExam',
            'subject',
            'plans:id,name,price,category,class_id,entrance_exam_id',
            'curatedQuestions.options',
            'curatedQuestions.subject',
            'curatedQuestions.topic',
        ]);

        $attempts = TestAttempt::query()
            ->where('test_id', $test->id)
            ->with(['user:id,name,email,mobile', 'result', 'subscription:id,plan_name'])
            ->latest('id')
            ->limit(200)
            ->get();

        $submitted = $attempts->filter(fn (TestAttempt $a) => $a->result !== null);
        $maxScore = (int) $test->total_questions * (int) $test->marks_per_question;
        $scores = $submitted->map(fn (TestAttempt $a) => (int) $a->result->score);

        $stats = [
            'totalAttempts' => $attempts->count(),
            'submittedCount' => $submitted->count(),
            'inProgressCount' => $attempts->where('status', TestAttempt::IN_PROGRESS)->count(),
            'uniqueStudents' => $attempts->pluck('user_id')->unique()->count(),
            'avgScore' => $scores->isNotEmpty() ? round((float) $scores->avg(), 1) : 0,
            'maxScore' => $maxScore,
            'avgPercent' => ($scores->isNotEmpty() && $maxScore > 0) ? round(max(0, (float) $scores->avg()) * 100 / $maxScore, 1) : 0,
            'highestScore' => $scores->isNotEmpty() ? (int) $scores->max() : 0,
            'lowestScore' => $scores->isNotEmpty() ? (int) $scores->min() : 0,
            'avgAccuracy' => $submitted->isNotEmpty() ? round((float) $submitted->avg(fn ($a) => (float) $a->result->accuracy), 1) : 0,
        ];

        $subjectLookup = $this->subjectNameMap(new EloquentCollection([$test]));
        $summary = $this->presentAdminSummary($test, $subjectLookup, null);
        $summary['questionsCount'] = $test->curatedQuestions->count();
        $summary['hasAttempts'] = $attempts->isNotEmpty();

        return [
            'test' => $summary,
            'questions' => $test->curatedQuestions->map(fn (Question $q) => [
                'id' => (string) $q->id,
                'position' => (int) $q->pivot->position,
                'marks' => (int) ($q->pivot->marks ?? $test->marks_per_question),
                'text' => $q->text,
                // The question paper shows the editor's rich text and pictures (small; a click opens them big).
                'textHtml' => $q->text_html,
                'imageUrl' => $q->imageUrl(),
                'textHi' => $q->text_hi,
                'difficulty' => $q->difficulty,
                'subject' => $q->subject?->name,
                'subjectId' => (string) $q->subject_id,
                'topic' => $q->topic?->name,
                'topicId' => (string) $q->topic_id,
                'correctLabel' => $q->correctLabels(),
                'type' => $q->questionType()->key,
                'multiple' => $q->isMultipleCorrect(),
                'options' => $q->options->map(fn ($o) => ['label' => $o->label, 'text' => $o->text, 'html' => $o->text_html, 'imageUrl' => $o->imageUrl(), 'isCorrect' => (bool) $o->is_correct])->values()->all(),
            ])->values()->all(),
            'stats' => $stats,
            'participation' => $attempts->map(fn (TestAttempt $a) => [
                'attemptId' => $a->public_id,
                'studentId' => (string) $a->user_id,
                'studentName' => $a->user?->name ?? 'Student',
                'studentEmail' => $a->user?->email ?? '',
                'status' => $a->status,
                'accessUsed' => $a->subscription?->plan_name ?? 'Free access',
                'startedAt' => $a->started_at->toIso8601String(),
                'submittedAt' => $a->submitted_at?->toIso8601String(),
                'score' => $a->result?->score,
                'maxScore' => $a->result?->max_score ?? $maxScore,
                'correct' => $a->result?->correct,
                'incorrect' => $a->result?->incorrect,
                'unattempted' => $a->result?->unattempted,
                'accuracy' => $a->result?->accuracy,
                'timeTakenSeconds' => $a->result?->time_taken_seconds,
            ])->values()->all(),
            'leaderboard' => $this->leaderboard($test),
        ];
    }

    /**
     * The test screen exactly as a student gets it (same active questions, order and options A, B, C…), for the
     * admin's Preview. No attempt is made and, as for students, no right answer or solution is sent.
     *
     * @return array{test: array<string, mixed>, questions: list<array<string, mixed>>}
     */
    public function adminPreview(Test $test): array
    {
        if (! $test->is_admin_managed) {
            throw new ApiException(404, 'Managed test not found.', 'not_found');
        }

        $test->loadMissing(['schoolClass', 'board', 'entranceExam', 'subject', 'topic']);
        $questions = $test->curatedQuestions()
            ->where('questions.status', 'active')
            ->with(['options', 'topic:id,name'])
            ->orderByPivot('position')
            ->get();
        $integrity = app(TestRules::class)->integrity($test->class_id, $test->entrance_exam_id);

        return [
            'test' => [
                'id' => (string) $test->id,
                'title' => $test->title,
                'status' => $test->status,
                'labels' => AttemptResource::labels($test),
                'totalQuestions' => $questions->count(),
                'durationMinutes' => (int) $test->duration_minutes,
                'marksPerQuestion' => (int) $test->marks_per_question,
                'negativeMarks' => (int) $test->negative_marks,
                'integrity' => ['screenLock' => $integrity['screen_lock'], 'maxWarnings' => $integrity['max_warnings']],
            ],
            'questions' => $questions->values()->map(fn (Question $q, int $i) => [
                'id' => (string) $q->id,
                'number' => $i + 1,
                'multiple' => $q->isMultipleCorrect(),
                'text' => $q->text,
                'textHtml' => $q->text_html,
                'textHi' => $q->text_hi,
                'imageUrl' => $q->imageUrl(),
                'options' => $q->options->sortBy('label')->values()->map(fn ($o) => [
                    'key' => $o->label,
                    'text' => $o->text,
                    'html' => $o->text_html,
                    'textHi' => $o->text_hi,
                    'imageUrl' => $o->imageUrl(),
                ])->all(),
                'marks' => $q->marks,
                'topic' => $q->topic?->name,
                'difficulty' => $q->difficulty,
            ])->all(),
        ];
    }

    /** Create a new Admin-controlled test (saved as Draft by default unless explicitly requested). */
    public function adminCreate(array $data, User $admin): Test
    {
        return DB::transaction(function () use ($data, $admin) {
            $questionIds = array_values(array_unique(array_map('intval', $data['question_ids'] ?? [])));
            $planIds = array_values(array_unique(array_map('intval', $data['plan_ids'] ?? [])));

            [$anchors, $subjectIds, $topicIds] = $this->resolveAnchors(
                $questionIds,
                isset($data['class_id']) ? (int) $data['class_id'] : null,
                isset($data['entrance_exam_id']) ? (int) $data['entrance_exam_id'] : null,
                $data['subject_ids'] ?? [],
                $data['topic_ids'] ?? [],
            );

            $totalQuestions = $questionIds !== []
                ? count($questionIds)
                : max(1, (int) ($data['total_questions'] ?? 10));

            $test = Test::query()->create([
                'is_admin_managed' => true,
                'category_id' => $anchors['category_id'],
                'class_id' => $anchors['class_id'],
                'board_id' => null,
                'entrance_exam_id' => $anchors['entrance_exam_id'],
                'subject_id' => $anchors['subject_id'],
                'topic_id' => $anchors['topic_id'],
                'subtopic_id' => $anchors['subtopic_id'],
                'mode' => Test::MODE_CENTRALIZED,
                'level' => $data['level'],
                'scope_key' => 'curated:'.uniqid('', true),
                'subject_ids' => $subjectIds,
                'topic_ids' => $topicIds,
                'title' => trim((string) $data['title']),
                'description' => isset($data['description']) ? trim((string) $data['description']) : null,
                'status' => Test::STATUS_DRAFT,
                'access_type' => $data['access_type'],
                'max_attempts' => array_key_exists('max_attempts', $data) ? $data['max_attempts'] : 1,
                'total_questions' => $totalQuestions,
                'duration_minutes' => (int) $data['duration_minutes'],
                'marks_per_question' => (int) $data['marks_per_question'],
                'negative_marks' => (int) ($data['negative_marks'] ?? 0),
                'available_from' => $data['available_from'] ?? null,
                'available_until' => $data['available_until'] ?? null,
                'created_by' => $admin->id,
            ]);

            if ($questionIds !== []) {
                $this->syncQuestionsInternal($test, $questionIds);
            }

            if ($test->access_type === Test::ACCESS_PAID && $planIds !== []) {
                $test->plans()->sync($planIds);
            }

            return $test->fresh();
        });
    }

    /**
     * Edit an Admin-managed test.
     * Enforces data integrity:
     *  - Published tests cannot have questions or scoring/difficulty mutated while live (unpublish first).
     *  - If completed attempts already exist, structural question/marking changes are blocked so past student records & rankings stay untouched.
     */
    public function adminUpdate(Test $test, array $data): Test
    {
        if (! $test->is_admin_managed) {
            throw new ApiException(404, 'Managed test not found.', 'not_found');
        }

        return DB::transaction(function () use ($test, $data) {
            $hasQuestionPayload = array_key_exists('question_ids', $data);
            $hasStructuralRuleChange = $hasQuestionPayload
                || (isset($data['marks_per_question']) && (int) $data['marks_per_question'] !== (int) $test->marks_per_question)
                || (isset($data['negative_marks']) && (int) $data['negative_marks'] !== (int) $test->negative_marks)
                || (isset($data['level']) && $data['level'] !== $test->level)
                || (isset($data['duration_minutes']) && (int) $data['duration_minutes'] !== (int) $test->duration_minutes);

            if ($test->isPublished() && $hasStructuralRuleChange) {
                throw new ApiException(422, 'Unpublish this test before editing its questions, difficulty, duration or marking scheme.', 'test_is_published');
            }

            if ($hasQuestionPayload && $test->attempts()->exists()) {
                throw new ApiException(422, 'Questions cannot be changed after students have attempted this test. Create a new test instead so past results remain accurate.', 'test_has_attempts');
            }

            $questionIds = $hasQuestionPayload
                ? array_values(array_unique(array_map('intval', $data['question_ids'] ?? [])))
                : $test->testQuestions()->pluck('question_id')->all();

            $classId = array_key_exists('class_id', $data)
                ? ($data['class_id'] ? (int) $data['class_id'] : null)
                : $test->class_id;
            $examId = array_key_exists('entrance_exam_id', $data)
                ? ($data['entrance_exam_id'] ? (int) $data['entrance_exam_id'] : null)
                : $test->entrance_exam_id;

            [$anchors, $subjectIds, $topicIds] = $this->resolveAnchors(
                $questionIds,
                $classId,
                $examId,
                $data['subject_ids'] ?? ($test->subject_ids ?? []),
                $data['topic_ids'] ?? ($test->topic_ids ?? []),
            );

            $test->update([
                'category_id' => $anchors['category_id'],
                'class_id' => $anchors['class_id'],
                'entrance_exam_id' => $anchors['entrance_exam_id'],
                'subject_id' => $anchors['subject_id'],
                'topic_id' => $anchors['topic_id'],
                'subtopic_id' => $anchors['subtopic_id'],
                'subject_ids' => $subjectIds,
                'topic_ids' => $topicIds,
                'title' => array_key_exists('title', $data) ? trim((string) $data['title']) : $test->title,
                'description' => array_key_exists('description', $data) ? ($data['description'] !== null ? trim((string) $data['description']) : null) : $test->description,
                'level' => $data['level'] ?? $test->level,
                'access_type' => $data['access_type'] ?? $test->access_type,
                'max_attempts' => array_key_exists('max_attempts', $data) ? $data['max_attempts'] : $test->max_attempts,
                'duration_minutes' => $data['duration_minutes'] ?? $test->duration_minutes,
                'marks_per_question' => $data['marks_per_question'] ?? $test->marks_per_question,
                'negative_marks' => $data['negative_marks'] ?? $test->negative_marks,
                'available_from' => array_key_exists('available_from', $data) ? $data['available_from'] : $test->available_from,
                'available_until' => array_key_exists('available_until', $data) ? $data['available_until'] : $test->available_until,
                'total_questions' => $questionIds !== []
                    ? count($questionIds)
                    : (int) ($data['total_questions'] ?? $test->total_questions),
            ]);

            if ($hasQuestionPayload) {
                $this->syncQuestionsInternal($test, $questionIds);
            }

            if (array_key_exists('plan_ids', $data)) {
                $planIds = $test->access_type === Test::ACCESS_PAID
                    ? array_values(array_unique(array_map('intval', $data['plan_ids'] ?? [])))
                    : [];
                $test->plans()->sync($planIds);
            } elseif ($test->access_type === Test::ACCESS_FREE) {
                $test->plans()->detach();
            }

            return $test->fresh();
        });
    }

    public function publish(Test $test): Test
    {
        if (! $test->is_admin_managed) {
            throw new ApiException(404, 'Managed test not found.', 'not_found');
        }

        $qCount = $test->curatedQuestions()->where('questions.status', 'active')->count();
        if ($qCount < 1) {
            throw new ApiException(422, 'Add at least one active question from the Question Bank before publishing this test.', 'empty_test_questions');
        }

        if ($test->access_type === Test::ACCESS_PAID && ! $test->plans()->exists()) {
            throw new ApiException(422, 'Assign at least one paid subscription plan before publishing a Paid Test.', 'plan_required_for_publish');
        }

        $test->forceFill([
            'status' => Test::STATUS_PUBLISHED,
            'total_questions' => $qCount,
            'published_at' => $test->published_at ?? now(),
        ])->save();

        return $test->fresh();
    }

    public function unpublish(Test $test): Test
    {
        if (! $test->is_admin_managed) {
            throw new ApiException(404, 'Managed test not found.', 'not_found');
        }

        $test->forceFill(['status' => Test::STATUS_UNPUBLISHED])->save();

        return $test->fresh();
    }

    // ------------------------------------------------------------------ Helpers

    /** @param list<int> $questionIds */
    private function syncQuestionsInternal(Test $test, array $questionIds): void
    {
        TestQuestion::query()->where('test_id', $test->id)->delete();

        $validIds = Question::query()->whereIn('id', $questionIds)->pluck('id')->flip();
        $now = now();
        $rows = [];
        $pos = 1;
        foreach ($questionIds as $qid) {
            if ($validIds->has($qid)) {
                $rows[] = [
                    'test_id' => $test->id,
                    'question_id' => $qid,
                    'position' => $pos++,
                    'marks' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }
        if ($rows !== []) {
            TestQuestion::query()->insert($rows);
        }
        $test->forceFill(['total_questions' => count($rows)])->save();
    }

    /**
     * Resolve compatible foreign-key anchors (`category_id`, `subject_id`, `topic_id`, `subtopic_id`)
     * plus explicit `subject_ids` / `topic_ids` arrays.
     *
     * @param  list<int>  $questionIds
     * @param  list<mixed>  $rawSubjectIds
     * @param  list<mixed>  $rawTopicIds
     * @return array{0: array{category_id: int, class_id: ?int, entrance_exam_id: ?int, subject_id: int, topic_id: int, subtopic_id: int}, 1: list<int>, 2: list<int>}
     */
    private function resolveAnchors(array $questionIds, ?int $classId, ?int $examId, array $rawSubjectIds, array $rawTopicIds): array
    {
        $questions = $questionIds !== []
            ? Question::query()->whereIn('id', $questionIds)->get(['id', 'subject_id', 'topic_id', 'subtopic_id', 'class_id', 'entrance_exam_id'])
            : collect();

        $subjectIds = collect($rawSubjectIds)->map(fn ($id) => (int) $id)->filter()->merge($questions->pluck('subject_id'))->unique()->values()->all();
        $topicIds = collect($rawTopicIds)->map(fn ($id) => (int) $id)->filter()->merge($questions->pluck('topic_id'))->unique()->values()->all();

        $firstQ = $questions->first();
        $subjectId = $firstQ?->subject_id ?? ($subjectIds[0] ?? null);
        if (! $subjectId) {
            $subjectId = Subject::query()
                ->when($classId, fn ($q) => $q->where('class_id', $classId))
                ->when($examId, fn ($q) => $q->where('entrance_exam_id', $examId))
                ->value('id') ?? Subject::query()->value('id');
        }
        if (! $subjectId) {
            throw new ApiException(422, 'Select at least one subject or question from the catalog.', 'subject_required');
        }

        $topicId = $firstQ?->topic_id
            ?? ($topicIds[0] ?? null)
            ?? Topic::query()->where('subject_id', $subjectId)->value('id')
            ?? Topic::query()->value('id');

        $subtopicId = $firstQ?->subtopic_id
            ?? Subtopic::query()->where('topic_id', $topicId)->value('id')
            ?? Subtopic::query()->value('id');

        if ($classId) {
            $categoryId = Category::idFor(Category::CLASS_WISE);
        } elseif ($examId) {
            $categoryId = Category::idFor(Category::ENTRANCE);
        } else {
            $subj = Subject::query()->find($subjectId);
            $categoryId = $subj?->entrance_exam_id ? Category::idFor(Category::ENTRANCE) : Category::idFor(Category::CLASS_WISE);
        }

        return [
            [
                'category_id' => $categoryId,
                'class_id' => $classId,
                'entrance_exam_id' => $classId ? null : $examId,
                'subject_id' => (int) $subjectId,
                'topic_id' => (int) $topicId,
                'subtopic_id' => (int) $subtopicId,
            ],
            $subjectIds ?: [(int) $subjectId],
            $topicIds ?: [(int) $topicId],
        ];
    }

    /** @param EloquentCollection<int, Test> $tests @return array<int, string> */
    private function subjectNameMap(EloquentCollection $tests): array
    {
        $ids = $tests->flatMap(fn (Test $t) => array_merge([$t->subject_id], $t->subject_ids ?? []))->filter()->unique()->values()->all();

        return $ids === [] ? [] : Subject::query()->whereIn('id', $ids)->pluck('name', 'id')->all();
    }

    /** @param Collection<int, TestAttempt> $attempts @param Collection<int, Subscription> $activeSubs @param list<int> $expiredPlanIds @param array<int, string> $subjectLookup */
    private function presentForStudent(Test $test, Collection $attempts, Collection $activeSubs, array $expiredPlanIds, array $subjectLookup): array
    {
        $submitted = $attempts->filter(fn (TestAttempt $a) => $a->status !== TestAttempt::IN_PROGRESS && $a->result !== null);
        $inProgress = $attempts->first(fn (TestAttempt $a) => $a->status === TestAttempt::IN_PROGRESS);
        $best = $submitted->sortByDesc(fn (TestAttempt $a) => $a->result->score)->first();
        $latest = $submitted->first();

        $assignedPlans = $test->plans->map(fn (Plan $p) => [
            'id' => (string) $p->id,
            'name' => $p->name,
            'price' => (int) $p->price,
        ])->values()->all();

        $assignedPlanIds = $test->plans->pluck('id')->all();
        $matchingActiveSub = $test->isFree()
            ? null
            : $activeSubs->first(fn (Subscription $s) => $s->plan_id !== null && in_array((int) $s->plan_id, $assignedPlanIds, true));

        $hasExpiredPlanForTest = ! $test->isFree()
            && ! $matchingActiveSub
            && count(array_intersect($assignedPlanIds, $expiredPlanIds)) > 0;

        $completedCount = $submitted->count();
        $limitReached = $test->max_attempts !== null && $completedCount >= $test->max_attempts;

        $studentStatus = match (true) {
            $inProgress !== null => 'in_progress',
            $test->isExpiredWindow() || $hasExpiredPlanForTest => 'expired',
            $test->isBeforeWindow() => 'upcoming',
            ! $test->isFree() && $matchingActiveSub === null => 'locked',
            $limitReached => 'completed',
            default => 'available',
        };

        $qCount = (int) ($test->test_questions_count ?? $test->total_questions);
        $subjectNames = collect($test->subject_ids ?? [$test->subject_id])
            ->map(fn ($id) => $subjectLookup[(int) $id] ?? null)
            ->filter()
            ->unique()
            ->values()
            ->all();

        // Screen lock of the test's course, so the instructions screen can explain it before the test starts.
        $lock = app(TestRules::class)->integrity($test->class_id, $test->entrance_exam_id);

        return [
            'id' => (string) $test->id,
            'title' => $test->title,
            'description' => $test->description,
            'integrity' => ['screenLock' => $lock['screen_lock'], 'maxWarnings' => $lock['max_warnings']],
            'accessType' => $test->access_type ?? Test::ACCESS_FREE,
            'level' => $test->level ?? Test::LEVEL_EASY,
            'courseName' => $test->schoolClass?->name ?? $test->entranceExam?->short_name ?? 'All Courses',
            'subjects' => $subjectNames ?: [$test->subject?->name ?? 'General'],
            'totalQuestions' => $qCount,
            'durationMinutes' => (int) $test->duration_minutes,
            'marksPerQuestion' => (int) $test->marks_per_question,
            'negativeMarks' => (int) $test->negative_marks,
            'maxMarks' => $qCount * (int) $test->marks_per_question,
            'maxAttempts' => $test->max_attempts,
            'attemptsUsed' => $completedCount,
            'attemptsLeft' => $test->max_attempts === null ? null : max(0, $test->max_attempts - $completedCount),
            'availableFrom' => $test->available_from?->toIso8601String(),
            'availableUntil' => $test->available_until?->toIso8601String(),
            'studentStatus' => $studentStatus,
            'activeAttemptId' => $inProgress?->public_id,
            'latestAttemptId' => $latest?->public_id,
            'bestScore' => $best?->result?->score,
            'bestPercent' => ($best?->result && $best->result->max_score > 0)
                ? round(max(0, $best->result->score) * 100 / $best->result->max_score, 1)
                : null,
            'completedCount' => $completedCount,
            'requiredPlans' => $assignedPlans,
            'activePlanName' => $matchingActiveSub?->plan_name,
        ];
    }

    /** @param array<int, string> $subjectLookup */
    private function presentAdminSummary(Test $t, array $subjectLookup, ?object $stat): array
    {
        $qCount = (int) ($t->test_questions_count ?? $t->total_questions);
        $subjectNames = collect($t->subject_ids ?? [$t->subject_id])
            ->map(fn ($id) => $subjectLookup[(int) $id] ?? null)
            ->filter()
            ->unique()
            ->values()
            ->all();

        return [
            'id' => (string) $t->id,
            'title' => $t->title,
            'description' => $t->description,
            'status' => $t->status ?? Test::STATUS_DRAFT,
            'accessType' => $t->access_type ?? Test::ACCESS_FREE,
            'level' => $t->level ?? Test::LEVEL_EASY,
            'category' => $t->class_id ? 'class' : ($t->entrance_exam_id ? 'entrance' : 'all'),
            'classId' => $t->class_id ? (string) $t->class_id : null,
            'examId' => $t->entrance_exam_id ? (string) $t->entrance_exam_id : null,
            'courseName' => $t->schoolClass?->name ?? $t->entranceExam?->short_name ?? 'All Courses (Global)',
            'subjectIds' => array_map('strval', $t->subject_ids ?? [$t->subject_id]),
            'topicIds' => array_map('strval', $t->topic_ids ?? [$t->topic_id]),
            'subjects' => $subjectNames ?: [$t->subject?->name ?? 'General'],
            'totalQuestions' => $qCount,
            'durationMinutes' => (int) $t->duration_minutes,
            'marksPerQuestion' => (int) $t->marks_per_question,
            'negativeMarks' => (int) $t->negative_marks,
            'maxMarks' => $qCount * (int) $t->marks_per_question,
            'maxAttempts' => $t->max_attempts,
            'availableFrom' => $t->available_from?->toIso8601String(),
            'availableUntil' => $t->available_until?->toIso8601String(),
            'publishedAt' => $t->published_at?->toIso8601String(),
            'createdBy' => $t->creator?->name,
            'plans' => $t->plans->map(fn (Plan $p) => ['id' => (string) $p->id, 'name' => $p->name, 'price' => (int) $p->price])->values()->all(),
            'attemptsCount' => (int) ($t->total_attempts_count ?? 0),
            'submittedCount' => (int) ($t->submitted_attempts_count ?? 0),
            'avgScore' => $stat ? round((float) $stat->avg_score, 1) : null,
            'avgAccuracy' => $stat ? round((float) $stat->avg_acc, 1) : null,
        ];
    }

    /** @param array{0: bool, 1: int}|null $course @return list<array<string, mixed>> */
    private function suggestedPlansFor(?array $course): array
    {
        return Plan::query()
            ->where('is_active', true)
            ->when($course, function ($q) use ($course) {
                [$isClass, $courseId] = $course;
                $q->where($isClass ? 'class_id' : 'entrance_exam_id', $courseId);
            })
            ->orderBy('sort_order')
            ->orderBy('price')
            ->limit(6)
            ->get()
            ->map(fn (Plan $p) => $p->toApi())
            ->all();
    }
}
