<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\TestAttempt;
use App\Models\TestAttemptEvent;
use App\Models\TestResult;
use App\Models\User;
use App\Services\Testing\TestLogService;
use App\Services\Testing\TestRules;
use App\Support\LocalTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Test logs for the super admin: every test a student took, with what happened in it from start to
 * submit (answers chosen, question moves, warnings, tab switches, full screen, offline, how it ended).
 */
class TestLogController extends Controller
{
    public function __construct(private readonly TestRules $rules) {}

    /** GET /admin/test-logs/students?q=&status=&flagged=1&days=&unreviewed=1&page= — one grouped row per student. */
    public function students(Request $request): JsonResponse
    {
        $f = $request->validate([
            'q' => ['nullable', 'string', 'max:80'],
            'status' => ['nullable', 'in:in_progress,completed,submitted,auto_submitted,left_window,time_up'],
            'flagged' => ['nullable', 'boolean'],
            'unreviewed' => ['nullable', 'boolean'],
            'days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'page' => ['nullable', 'integer', 'min:1'],
            'perPage' => ['nullable', 'integer', 'min:10', 'max:100'],
        ]);

        $attemptsQuery = $this->filteredAttemptsQuery($request, $f);

        $stats = [
            'attempts' => (clone $attemptsQuery)->count(),
            'inProgress' => (clone $attemptsQuery)->where('status', TestAttempt::IN_PROGRESS)->count(),
            'withWarnings' => (clone $attemptsQuery)->where('focus_losses', '>', 0)->count(),
            'leftWindow' => (clone $attemptsQuery)->where('submit_reason', TestAttempt::REASON_LEFT_WINDOW)->count(),
            'unreviewedFlagged' => (clone $attemptsQuery)->unreviewedFlagged()->count(),
        ];

        $leaveTypesSql = implode(',', array_map(fn ($t) => "'{$t}'", TestAttemptEvent::LEAVE_TYPES));
        $grouped = (clone $attemptsQuery)
            ->selectRaw("user_id, COUNT(*) AS tests_count, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS in_progress_count, SUM(CASE WHEN focus_losses > 0 THEN 1 ELSE 0 END) AS warnings_count, SUM(CASE WHEN submit_reason = ? THEN 1 ELSE 0 END) AS left_window_count, SUM(CASE WHEN flagged_reviewed_at IS NULL AND (focus_losses > 0 OR submit_reason = ? OR EXISTS (SELECT 1 FROM test_attempt_events e WHERE e.test_attempt_id = test_attempts.id AND e.type IN ({$leaveTypesSql}))) THEN 1 ELSE 0 END) AS unreviewed_flagged_count, MAX(started_at) AS last_started_at, MAX(id) AS latest_attempt_id", [
                TestAttempt::IN_PROGRESS,
                TestAttempt::REASON_LEFT_WINDOW,
                TestAttempt::REASON_LEFT_WINDOW,
            ])
            ->whereNotNull('user_id')
            ->groupBy('user_id')
            ->orderByDesc('latest_attempt_id')
            ->paginate($f['perPage'] ?? 30);

        $userIds = collect($grouped->items())->pluck('user_id')->filter()->values();
        $users = User::query()
            ->whereIn('id', $userIds)
            ->with(['profile:user_id,current_class,target_exam'])
            ->get(['id', 'name', 'email', 'mobile'])
            ->keyBy('id');

        // Each student's plans in use now (as SubscriptionService::current): the list shows how many.
        $plans = Subscription::query()->whereIn('user_id', $userIds)->current()->withCount('attempts')->orderBy('id')->get()
            ->filter(fn (Subscription $s) => $s->testsLeft() !== 0)
            ->groupBy('user_id');

        $classNames = SchoolClass::query()->pluck('name', 'id');
        $examNames = EntranceExam::query()->pluck('short_name', 'id');
        $testedTracks = DB::table('test_attempts')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->whereIn('test_attempts.user_id', $userIds)
            ->select('test_attempts.user_id', 'tests.class_id', 'tests.entrance_exam_id')
            ->distinct()
            ->get()
            ->groupBy('user_id');

        $rows = collect($grouped->items())->map(function ($g) use ($users, $classNames, $examNames, $testedTracks, $plans) {
            $u = $users->get($g->user_id);
            $courses = collect();
            if ($u?->profile?->current_class) {
                $courses->push('Class '.$u->profile->current_class);
            }
            if ($u?->profile?->target_exam) {
                $courses->push($u->profile->target_exam);
            }
            foreach ($testedTracks->get($g->user_id, collect()) as $t) {
                if ($t->class_id && $classNames->has($t->class_id)) {
                    $courses->push($classNames->get($t->class_id));
                }
                if ($t->entrance_exam_id && $examNames->has($t->entrance_exam_id)) {
                    $courses->push($examNames->get($t->entrance_exam_id));
                }
            }

            return [
                'userId' => (string) $g->user_id,
                'name' => $u?->name ?? 'Deleted student',
                'email' => $u?->email ?? '',
                'mobile' => $u?->mobile,
                'courses' => $courses->filter()->unique()->values()->all(),
                'plans' => $plans->get($g->user_id, collect())->pluck('plan_name')->values()->all(),
                'testsCount' => (int) $g->tests_count,
                'inProgressCount' => (int) $g->in_progress_count,
                'warningsCount' => (int) $g->warnings_count,
                'leftWindowCount' => (int) $g->left_window_count,
                'unreviewedFlaggedCount' => (int) $g->unreviewed_flagged_count,
                'lastTestAt' => $g->last_started_at ? Carbon::parse($g->last_started_at)->toIso8601String() : null,
            ];
        })->values();

        return response()->json([
            'data' => $rows,
            'meta' => [
                'page' => $grouped->currentPage(),
                'perPage' => $grouped->perPage(),
                'total' => $grouped->total(),
                'stats' => $stats,
            ],
        ]);
    }

    /** GET /admin/test-logs?userId=&plan=&q=&status=&flagged=1&unreviewed=1&days=&from=&to=&page= — `plan`: a subscription id, or "free". */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'userId' => ['nullable', 'integer'],
            'plan' => ['nullable', 'regex:/^(free|\d+)$/'],
            'q' => ['nullable', 'string', 'max:80'],
            'status' => ['nullable', 'in:in_progress,completed,submitted,auto_submitted,left_window,time_up'],
            'flagged' => ['nullable', 'boolean'],
            'unreviewed' => ['nullable', 'boolean'],
            'days' => ['nullable', 'integer', 'min:1', 'max:90'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'page' => ['nullable', 'integer', 'min:1'],
            'perPage' => ['nullable', 'integer', 'min:10', 'max:100'],
        ]);

        $query = $this->filteredAttemptsQuery($request, $f);

        $stats = [
            'attempts' => (clone $query)->count(),
            'inProgress' => (clone $query)->where('status', TestAttempt::IN_PROGRESS)->count(),
            'withWarnings' => (clone $query)->where('focus_losses', '>', 0)->count(),
            'leftWindow' => (clone $query)->where('submit_reason', TestAttempt::REASON_LEFT_WINDOW)->count(),
            'unreviewedFlagged' => (clone $query)->unreviewedFlagged()->count(),
        ];

        // One student's page: their average and best marks (%) over every matching test, not just this page.
        if (! empty($f['userId'])) {
            $percents = TestResult::query()
                ->whereIn('test_attempt_id', (clone $query)->select('test_attempts.id'))
                ->where('max_score', '>', 0)
                ->get(['score', 'max_score'])
                ->map(fn (TestResult $r): float => max(0, (float) $r->score) / (float) $r->max_score * 100);
            $stats['avgPercent'] = $percents->isEmpty() ? null : round((float) $percents->avg(), 1);
            $stats['bestPercent'] = $percents->isEmpty() ? null : round((float) $percents->max(), 1);
        }

        $page = $query->with(['user:id,name,email,mobile', 'test.subject:id,name', 'result'])
            ->orderByDesc('id')->paginate($f['perPage'] ?? 30);
        $counts = $this->countsFor(collect($page->items())->pluck('id'));

        $studentMeta = null;
        if (! empty($f['userId'])) {
            $u = User::query()->with(['profile:user_id,current_class,target_exam'])->find($f['userId'], ['id', 'name', 'email', 'mobile']);
            if ($u) {
                $courses = collect([
                    $u->profile?->current_class ? 'Class '.$u->profile->current_class : null,
                    $u->profile?->target_exam,
                ])->filter()->unique()->values()->all();
                $studentMeta = [
                    'id' => (string) $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'mobile' => $u->mobile,
                    'courses' => $courses,
                    // To pick whose tests to see: each plan the student has or took tests on, and the free tests.
                    'plans' => Subscription::query()->where('user_id', $u->id)
                        ->where(fn (Builder $q) => $q->where('status', Subscription::ACTIVE)->orWhereHas('attempts'))
                        ->withCount('attempts')->orderBy('id')->get()
                        ->map(fn (Subscription $s) => ['id' => (string) $s->id, 'name' => $s->plan_name, 'status' => $s->status, 'tests' => (int) $s->attempts_count])
                        ->values()->all(),
                    'freeTests' => TestAttempt::query()->where('user_id', $u->id)->whereNull('subscription_id')->count(),
                ];
            }
        }

        return response()->json([
            'data' => collect($page->items())->map(fn (TestAttempt $a) => $this->row($a, $counts->get($a->id, collect())))->values(),
            'meta' => [
                'page' => $page->currentPage(),
                'perPage' => $page->perPage(),
                'total' => $page->total(),
                'stats' => $stats,
                'student' => $studentMeta,
            ],
        ]);
    }

    /** Shared attempt filter builder for both grouped student logs and individual attempt logs. */
    private function filteredAttemptsQuery(Request $request, array $f): Builder
    {
        return TestAttempt::query()
            ->when($f['userId'] ?? null, fn (Builder $q, $v) => $q->where('user_id', $v))
            ->when($f['plan'] ?? null, fn (Builder $q, string $v) => $v === 'free' ? $q->whereNull('subscription_id') : $q->where('subscription_id', (int) $v))
            ->when($f['status'] ?? null, function (Builder $q, string $v) {
                match ($v) {
                    // Finished either way (by the student or automatically): the ones with a result.
                    'completed' => $q->whereIn('status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED]),
                    'left_window', 'time_up' => $q->where('submit_reason', $v),
                    default => $q->where('status', $v),
                };
            })
            ->when($request->boolean('flagged'), fn (Builder $q) => $q->flagged())
            ->when($request->boolean('unreviewed'), fn (Builder $q) => $q->whereNull('flagged_reviewed_at'))
            ->when($f['days'] ?? null, function (Builder $q, int $days) use ($request) {
                $since = LocalTime::startOfDayUtc()->subDays($days - 1);
                if ($request->boolean('flagged')) {
                    $q->where('submitted_at', '>=', $since);
                } else {
                    $q->whereRaw('COALESCE(submitted_at, started_at) >= ?', [$since]);
                }
            })
            ->when($f['from'] ?? null, fn (Builder $q, $v) => $q->where('started_at', '>=', LocalTime::startOfDayUtc($v)))
            ->when($f['to'] ?? null, fn (Builder $q, $v) => $q->where('started_at', '<=', LocalTime::endOfDayUtc($v)))
            ->when($f['q'] ?? null, function (Builder $q, string $v) {
                $like = '%'.addcslashes($v, '%_\\').'%';
                $q->where(fn (Builder $w) => $w->whereHas('user', fn (Builder $u) => $u->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('mobile', 'like', $like))
                    ->orWhereHas('test', fn (Builder $t) => $t->where('title', 'like', $like)));
            });
    }

    /** GET /admin/test-logs/{attempt} — the test's summary and its whole log, in order (marks flagged tests reviewed on view). */
    public function show(TestAttempt $attempt): JsonResponse
    {
        if ($attempt->flagged_reviewed_at === null && $attempt->isFlagged()) {
            $attempt->forceFill(['flagged_reviewed_at' => now()])->save();
        }

        $attempt->load(['user:id,name,email,mobile', 'test.subject:id,name', 'test.schoolClass:id,name', 'test.entranceExam:id,short_name', 'result']);
        $events = TestAttemptEvent::query()->where('test_attempt_id', $attempt->id)
            ->orderBy('occurred_at')->orderBy('id')->limit(TestLogService::MAX_EVENTS_PER_ATTEMPT)->get();

        return $this->ok([
            'attempt' => $this->row($attempt, $this->countsFor(collect([$attempt->id]))->get($attempt->id, collect())),
            'events' => $events->map(fn (TestAttemptEvent $e) => $e->toApi())->values(),
        ]);
    }

    /** POST /admin/test-logs/review-flagged — marks one flagged attempt or all unreviewed flagged attempts as reviewed. */
    public function reviewFlagged(Request $request): JsonResponse
    {
        $v = $request->validate([
            'attemptId' => ['nullable', 'string', 'max:64'],
            'days' => ['nullable', 'integer', 'min:1', 'max:90'],
        ]);

        $query = TestAttempt::query()->unreviewedFlagged()
            ->when($v['attemptId'] ?? null, fn (Builder $q, string $id) => $q->where('public_id', $id))
            ->when($v['days'] ?? null, fn (Builder $q, int $days) => $q->where(
                'submitted_at',
                '>=',
                LocalTime::startOfDayUtc()->subDays($days - 1),
            ));

        $reviewed = $query->update(['flagged_reviewed_at' => now()]);

        return $this->ok(['reviewed' => $reviewed]);
    }

    /**
     * Per attempt and event type: how many, and the time they add up to (time away from the screen).
     *
     * @param  Collection<int, int>  $attemptIds
     * @return Collection<int, Collection<string, object{n: int, ms: int}>>
     */
    private function countsFor(Collection $attemptIds): Collection
    {
        if ($attemptIds->isEmpty()) {
            return collect();
        }

        return TestAttemptEvent::query()->whereIn('test_attempt_id', $attemptIds)
            ->select('test_attempt_id', 'type', DB::raw('COUNT(*) AS n'), DB::raw('COALESCE(SUM(duration_ms), 0) AS ms'))
            ->groupBy('test_attempt_id', 'type')->toBase()->get()
            ->groupBy('test_attempt_id')
            ->map(fn (Collection $rows) => $rows->keyBy('type')->map(fn ($r) => (object) ['n' => (int) $r->n, 'ms' => (int) $r->ms]));
    }

    /**
     * @param  Collection<string, object{n: int, ms: int}>  $c
     * @return array<string, mixed>
     */
    private function row(TestAttempt $a, Collection $c): array
    {
        $n = fn (string ...$types) => collect($types)->sum(fn ($t) => $c->get($t)?->n ?? 0);
        $ms = fn (string ...$types) => collect($types)->sum(fn ($t) => $c->get($t)?->ms ?? 0);
        $lock = $this->rules->integrity($a->test->class_id, $a->test->entrance_exam_id);
        $end = $a->submitted_at ?? ($a->isInProgress() ? now()->min($a->expires_at) : $a->expires_at);

        return [
            'id' => $a->public_id,
            'student' => $a->user ? [
                'id' => (string) $a->user->id,
                'name' => $a->user->name,
                'email' => $a->user->email,
                'mobile' => $a->user->mobile,
                // The class or entrance exam this test was taken for (Class 10, JEE Main), only on one test's page.
                ...($a->test->relationLoaded('schoolClass') ? ['courses' => collect([
                    $a->test->schoolClass?->name,
                    $a->test->relationLoaded('entranceExam') ? $a->test->entranceExam?->short_name : null,
                ])->filter()->values()->all()] : []),
            ] : null,
            'test' => ['title' => $a->test->title, 'subject' => $a->test->subject?->name, 'mode' => $a->test->mode ?? 'topic', 'questions' => (int) $a->test->total_questions, 'durationMinutes' => (int) $a->test->duration_minutes],
            'status' => $a->status,
            'submitReason' => $a->submit_reason,
            'startedAt' => $a->started_at->toIso8601String(),
            'expiresAt' => $a->expires_at->toIso8601String(),
            'submittedAt' => $a->submitted_at?->toIso8601String(),
            'durationSeconds' => max(0, (int) $a->started_at->diffInSeconds($end, true)),
            'warnings' => (int) $a->focus_losses,
            'maxWarnings' => $lock['max_warnings'],
            'screenLock' => $lock['screen_lock'],
            'flagged' => $a->focus_losses > 0 || $a->submit_reason === TestAttempt::REASON_LEFT_WINDOW || $n(...TestAttemptEvent::LEAVE_TYPES) > 0,
            'flaggedReviewedAt' => $a->flagged_reviewed_at?->toIso8601String(),
            'score' => $a->result?->score,
            'maxScore' => (int) $a->test->total_questions * (int) $a->test->marks_per_question,
            'accuracy' => $a->result?->accuracy,
            'counts' => [
                'events' => (int) $c->sum('n'),
                'tabSwitches' => $n('tab_hidden'),
                'appSwitches' => $n('window_blur'),
                'fullscreenExits' => $n('fullscreen_exit'),
                'awaySeconds' => (int) round($ms('tab_visible', 'window_focus') / 1000),
                'answerClicks' => $n('answer_select', 'answer_clear'),
                'moves' => $n('navigate'),
                'marks' => $n('mark', 'unmark'),
                'refreshes' => max(0, $n('opened') - 1),
                'offline' => $n('offline'),
                'copyPaste' => $n('copy', 'paste', 'right_click'),
            ],
        ];
    }
}
