<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdaptiveConfigRequest;
use App\Http\Resources\ResultResource;
use App\Http\Resources\ReviewQuestionResource;
use App\Models\ContactMessage;
use App\Models\DifficultySetting;
use App\Models\EntranceExam;
use App\Models\Payment;
use App\Models\PerformanceAnalytic;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\SkillScore;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\SupportTicket;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use App\Services\AdaptiveEngine\AdaptiveConfig;
use App\Services\Scoring\ProgressService;
use App\Services\Subscriptions\SubscriptionService;
use App\Services\Testing\AttemptService;
use App\Support\LocalTime;
use App\Support\QuestionStats;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Read/config endpoints for the admin panel. Each route carries its own permission middleware. */
class AdminController extends Controller
{
    public const ANALYTICS_CACHE_KEY = 'admin:analytics';

    public static function flushAnalyticsCache(): void
    {
        Cache::forget(self::ANALYTICS_CACHE_KEY);
    }

    /** GET /admin/analytics */
    public function analytics(): JsonResponse
    {
        return $this->ok(Cache::remember(self::ANALYTICS_CACHE_KEY, 60, function () {
            $since = LocalTime::now()->subDays(29)->startOfDay();
            $daily = PerformanceAnalytic::query()->where('dimension', 'platform')->where('date', '>=', $since)->orderBy('date')->get()->keyBy(fn ($r) => $r->date->toDateString());
            $days = collect(range(0, 29))->map(fn ($i) => $since->copy()->addDays($i))->map(fn ($d) => ['date' => $d->toIso8601String(), 'attempts' => (int) ($daily[$d->toDateString()]->attempts ?? 0)]);

            $subjects = PerformanceAnalytic::query()->where('dimension', 'subject')->where('date', '>=', $since)
                ->selectRaw('dimension_id, SUM(questions_correct) AS c, SUM(questions_answered) AS a')->groupBy('dimension_id')->get();
            $names = Subject::query()->pluck('name', 'id');
            $subjectAccuracy = $subjects
                ->groupBy(fn ($s) => trim((string) ($names[$s->dimension_id] ?? '—')))
                ->map(function ($rows, $subject) {
                    $correct = $rows->sum('c');
                    $answered = $rows->sum('a');

                    return [
                        'subject' => $subject,
                        'accuracy' => $answered ? (int) round($correct / $answered * 100) : 0,
                    ];
                })
                ->sortByDesc('accuracy')
                ->values();

            // The question bank's numbers change only when questions do: kept until then (QuestionStats).
            $bank = QuestionStats::remember('admin-analytics', function () {
                $stats = Question::query()->selectRaw("
                    COUNT(*) AS total,
                    SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count,
                    SUM(CASE WHEN status != 'active' THEN 1 ELSE 0 END) AS inactive_count,
                    SUM(CASE WHEN text_hi IS NOT NULL AND text_hi != '' THEN 1 ELSE 0 END) AS bilingual_count,
                    SUM(CASE WHEN class_id IS NOT NULL THEN 1 ELSE 0 END) AS class_count,
                    SUM(CASE WHEN entrance_exam_id IS NOT NULL THEN 1 ELSE 0 END) AS entrance_count
                ")->first();
                $bySubject = Question::query()->whereNotNull('subject_id')->groupBy('subject_id')->selectRaw('subject_id, COUNT(*) AS n')->pluck('n', 'subject_id');
                $names = Subject::query()->whereIn('id', $bySubject->keys())->pluck('name', 'id');

                return [
                    'total' => (int) ($stats->total ?? 0),
                    'difficultyMix' => collect(Question::DIFFICULTIES)->mapWithKeys(fn ($d) => [$d => 0])
                        ->merge(Question::query()->groupBy('difficulty')->selectRaw('difficulty, COUNT(*) AS n')->pluck('n', 'difficulty')->map(fn ($n) => (int) $n)->only(Question::DIFFICULTIES))
                        ->all(),
                    'breakdown' => [
                        'active' => (int) ($stats->active_count ?? 0),
                        'inactive' => (int) ($stats->inactive_count ?? 0),
                        'bilingual' => (int) ($stats->bilingual_count ?? 0),
                        'classCount' => (int) ($stats->class_count ?? 0),
                        'entranceCount' => (int) ($stats->entrance_count ?? 0),
                        // Subjects of the same name (e.g. Physics in every class) are counted together.
                        'topSubjects' => $bySubject->groupBy(fn ($n, $id) => $names[$id] ?? null, true)->filter(fn ($rows, $name) => $name !== '')
                            ->map(fn ($rows, $name) => ['subject' => $name, 'count' => (int) $rows->sum()])
                            ->sortByDesc('count')->take(6)->values()->all(),
                    ],
                ];
            });

            return [
                'totals' => [
                    'students' => User::query()->where('role', User::ROLE_STUDENT)->count(),
                    'questions' => $bank['total'],
                    'attempts' => TestResult::query()->count(),
                    'avgAccuracy' => (int) round(TestResult::query()->where('created_at', '>=', $since)->avg('accuracy') ?? 0),
                    'activeSubscribers' => Subscription::query()->current()->distinct()->count('user_id'),
                    'pendingRequests' => Subscription::query()->where('status', Subscription::PENDING)->count(),
                ],
                'attemptsByDay' => $days->values()->all(),
                'subjectAccuracy' => $subjectAccuracy->values()->all(),
                'difficultyMix' => $bank['difficultyMix'],
                'questionBreakdown' => $bank['breakdown'],
            ];
        }));
    }

    /**
     * GET /admin/overview: the live part of the super admin dashboard. Today's figures (with
     * yesterday's for comparison), the work waiting for the team, the courses with the latest tests and
     * the latest queries / inquiries.
     *
     * @return JsonResponse data: array{today: array{newStudents: int, testsTaken: int, revenue: float, activeStudents: int}, yesterday: array{newStudents: int, testsTaken: int, revenue: float}, attention: array{pendingPayments: int, openQueries: int, newInquiries: int, flaggedTests: int}, courseResults: list<array<string, mixed>>, recentMessages: list<array<string, mixed>>}
     */
    public function overview(ProgressService $progress): JsonResponse
    {
        $todayStart = LocalTime::startOfDayUtc();
        $yesterdayStart = $todayStart->copy()->subDay();
        $weekStart = $todayStart->copy()->subDays(6);

        $students = fn () => User::query()->where('role', User::ROLE_STUDENT)->whereNotNull('email_verified_at');
        $revenue = fn (Carbon $from, Carbon $to) => round(Payment::query()->where('status', Payment::STATUS_SUCCESS)
            ->whereBetween('paid_at', [$from, $to])->sum('amount_paise') / 100, 2);
        $figures = fn (Carbon $from, Carbon $to) => [
            'newStudents' => $students()->whereBetween('created_at', [$from, $to])->count(),
            'testsTaken' => TestResult::query()->whereBetween('created_at', [$from, $to])->count(),
            'revenue' => $revenue($from, $to),
        ];

        return $this->ok([
            'today' => [
                ...$figures($todayStart, now()),
                'activeStudents' => TestResult::query()->where('created_at', '>=', $weekStart)->distinct()->count('user_id'),
            ],
            'yesterday' => $figures($yesterdayStart, $todayStart->copy()->subSecond()),
            'attention' => [
                'pendingPayments' => Payment::query()->where('status', Payment::STATUS_PENDING)->count(),
                'openQueries' => SupportTicket::query()->where('status', SupportTicket::OPEN)->count(),
                'newInquiries' => ContactMessage::query()->where('status', 'new')->count(),
                'flaggedTests' => TestAttempt::query()->where('submitted_at', '>=', $weekStart)
                    ->unreviewedFlagged()->count(),
            ],
            'courseResults' => $this->courseResults($progress),
            'recentMessages' => $this->recentMessages(),
        ]);
    }

    /**
     * The courses (classes and exams) with the most recent tests: how many students took tests in
     * each, how many tests and their average marks. A test with no course of its own (the old
     * platform-wide free tests) counts for the student's course.
     *
     * @return list<array{category: string, id: string, name: string, students: int, tests: int, avgPercent: ?float, lastTestAt: string}>
     */
    private function courseResults(ProgressService $progress, int $limit = 6): array
    {
        $rows = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->groupBy('test_results.user_id', 'tests.class_id', 'tests.entrance_exam_id')
            ->selectRaw('test_results.user_id, tests.class_id, tests.entrance_exam_id, COUNT(*) AS tests, MAX(test_results.created_at) AS last_at,
                SUM(CASE WHEN test_results.max_score > 0 THEN (CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END) * 100.0 / test_results.max_score END) AS pct_sum,
                SUM(CASE WHEN test_results.max_score > 0 THEN 1 ELSE 0 END) AS pct_count')
            ->get();

        $noCourse = $rows->filter(fn ($r) => ! $r->class_id && ! $r->entrance_exam_id)->pluck('user_id')->unique();
        $courseOf = User::query()->whereIn('id', $noCourse)->with('profile')->get()
            ->mapWithKeys(fn (User $u) => [$u->id => $progress->courseFor($u)]);

        $courses = [];
        foreach ($rows as $r) {
            $key = match (true) {
                (bool) $r->class_id => "class:{$r->class_id}",
                (bool) $r->entrance_exam_id => "entrance:{$r->entrance_exam_id}",
                default => ($c = $courseOf[$r->user_id] ?? null) ? ($c[0] ? 'class:' : 'entrance:').$c[1] : null,
            };
            if ($key === null) {
                continue;
            }
            $course = $courses[$key] ?? ['students' => [], 'tests' => 0, 'pctSum' => 0.0, 'pctCount' => 0, 'lastAt' => ''];
            $course['students'][$r->user_id] = true;
            $course['tests'] += (int) $r->tests;
            $course['pctSum'] += (float) $r->pct_sum;
            $course['pctCount'] += (int) $r->pct_count;
            $course['lastAt'] = max($course['lastAt'], (string) $r->last_at);
            $courses[$key] = $course;
        }
        uasort($courses, fn ($a, $b) => strcmp($b['lastAt'], $a['lastAt']));
        $courses = array_slice($courses, 0, $limit, true);

        $classNames = SchoolClass::query()->pluck('name', 'id');
        $examNames = EntranceExam::query()->get(['id', 'name', 'short_name'])->mapWithKeys(fn ($e) => [$e->id => $e->short_name ?: $e->name]);

        return collect($courses)->map(function (array $c, string $key) use ($classNames, $examNames) {
            [$category, $id] = explode(':', $key);

            return [
                'category' => $category,
                'id' => $id,
                'name' => (string) ($category === 'class' ? $classNames[(int) $id] ?? 'Class' : $examNames[(int) $id] ?? 'Exam'),
                'students' => count($c['students']),
                'tests' => $c['tests'],
                'avgPercent' => $c['pctCount'] ? round($c['pctSum'] / $c['pctCount'], 1) : null,
                'lastTestAt' => Carbon::parse($c['lastAt'])->toIso8601String(),
            ];
        })->values()->all();
    }

    /**
     * The latest student queries (support tickets, by last activity) and website inquiries (Contact us), newest first.
     *
     * @return list<array{kind: 'query'|'inquiry', id: string, name: string, title: string, preview: ?string, status: string, at: string}>
     */
    private function recentMessages(int $limit = 6): array
    {
        $queries = SupportTicket::query()->with(['user:id,name', 'messages'])->latest('last_activity_at')->latest('id')->limit($limit)->get()
            ->map(fn (SupportTicket $t) => [
                'kind' => 'query',
                'id' => (string) $t->id,
                'name' => $t->user?->name ?? 'Deleted student',
                'title' => $t->subject,
                'preview' => $t->toApi()['preview'],
                'status' => $t->status,
                'at' => ($t->last_activity_at ?? $t->created_at)->toIso8601String(),
            ]);
        $inquiries = ContactMessage::query()->latest()->latest('id')->limit($limit)->get()
            ->map(fn (ContactMessage $m) => [
                'kind' => 'inquiry',
                'id' => (string) $m->id,
                'name' => $m->name,
                'title' => ucfirst($m->topic).' inquiry',
                'preview' => mb_strimwidth((string) $m->message, 0, 140, '…'),
                'status' => $m->status,
                'at' => $m->created_at->toIso8601String(),
            ]);

        return $queries->concat($inquiries)->sortByDesc('at')->take($limit)->values()->all();
    }

    /** GET /admin/students (?page=&per_page=&search=&status=) */
    public function students(Request $request, SubscriptionService $subscriptions): JsonResponse
    {
        $search = trim($request->string('search')->toString());
        $status = $request->string('status')->toString();

        $query = User::query()
            ->where('role', User::ROLE_STUDENT)
            // Only real students: a sign-up not verified with the OTP isn't listed (and is removed after a day).
            ->whereNotNull('email_verified_at')
            ->when($status !== '' && $status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('mobile', 'like', $like));
            })
            ->with(['profile:user_id,current_class,target_exam'])
            ->withCount(['results', 'attempts'])
            ->withMax('results', 'created_at')
            ->latest('id');

        if ($request->filled('page')) {
            $page = $query->paginate(min(100, max(1, $request->integer('per_page', 50))));
            $users = collect($page->items());
            $meta = ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()];
        } else {
            $users = $query->limit(2000)->get();
            $meta = null;
        }

        $userIds = $users->pluck('id')->all();
        if ($userIds === []) {
            return $meta ? response()->json(['data' => [], 'meta' => $meta]) : $this->ok([]);
        }

        $scores = SkillScore::query()->where('level', SkillScore::OVERALL)->whereIn('user_id', $userIds)->pluck('score', 'user_id');
        // Overall percentage: the average marks % of each student's tests (a negative total counts as 0).
        $percents = DB::table('test_results')->where('max_score', '>', 0)->whereIn('user_id', $userIds)->groupBy('user_id')
            ->selectRaw('user_id, AVG((CASE WHEN score < 0 THEN 0 ELSE score END) * 100.0 / max_score) AS pct')
            ->pluck('pct', 'user_id');
        $active = Subscription::query()->current()->whereIn('user_id', $userIds)->withCount('attempts')->orderBy('id')->get()->filter(fn (Subscription $s) => $s->testsLeft() !== 0)->groupBy('user_id');
        $pending = Subscription::query()->where('status', Subscription::PENDING)->whereIn('user_id', $userIds)->get()->groupBy('user_id');
        $freeLimit = $subscriptions->freeTestLimit();
        $byTrack = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->whereIn('test_attempts.user_id', $userIds)
            ->selectRaw('test_attempts.user_id AS uid, SUM(CASE WHEN tests.class_id IS NOT NULL THEN 1 ELSE 0 END) AS c, SUM(CASE WHEN tests.class_id IS NULL THEN 1 ELSE 0 END) AS e')
            ->groupBy('test_attempts.user_id')->get()->keyBy('uid');
        // Free tests cover only the track of each student's first test.
        $firstTrack = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->whereIn('test_attempts.id', DB::table('test_attempts')->whereIn('user_id', $userIds)->selectRaw('MIN(id)')->groupBy('user_id'))
            ->get(['test_attempts.user_id', 'tests.class_id'])->mapWithKeys(fn ($r) => [$r->user_id => $r->class_id ? 'class' : 'entrance']);

        $mapped = $users->map(fn (User $u) => [
            'id' => (string) $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'mobile' => $u->mobile,
            'verified' => $u->isVerified(),
            'currentClass' => $u->profile?->current_class ? (int) $u->profile->current_class : null,
            'targetExam' => $u->profile?->target_exam,
            'testsTaken' => $u->results_count,
            'testsStarted' => $u->attempts_count,
            'freeTrack' => $firstTrack[$u->id] ?? null,
            'freeTestsLeft' => max(0, $freeLimit + (int) $u->bonus_free_tests - (int) (isset($firstTrack[$u->id]) ? ($firstTrack[$u->id] === 'class' ? $byTrack[$u->id]->c : $byTrack[$u->id]->e) : 0)),
            'plans' => ($active[$u->id] ?? collect())->map(fn (Subscription $s) => ['planName' => $s->plan_name, 'testsLeft' => $s->testsLeft(), 'endsAt' => $s->ends_at?->toIso8601String()])->values(),
            'pendingPlans' => ($pending[$u->id] ?? collect())->pluck('plan_name')->values(),
            'skillScore' => (int) ($scores[$u->id] ?? 0),
            'overallPercent' => isset($percents[$u->id]) ? round((float) $percents[$u->id], 1) : null,
            'lastActiveAt' => ($u->results_max_created_at ? Carbon::parse($u->results_max_created_at) : $u->updated_at)->toIso8601String(),
            'status' => $u->status,
        ])->values();

        return $meta ? response()->json(['data' => $mapped, 'meta' => $meta]) : $this->ok($mapped);
    }

    /**
     * GET /admin/courses: every class and exam with the students studying it. A student belongs to the
     * course their portal shows (ProgressService::courseFor), so each one is counted once; students with
     * no course yet are listed last under "No course yet". Inactive courses appear only when they have students.
     *
     * @return JsonResponse data: list<array{category: 'class'|'entrance'|'none', id: string, name: string, students: list<array{id: string, name: string, email: string, mobile: ?string, testsTaken: int, overallPercent: ?float, lastActiveAt: string, status: string}>}>
     */
    public function courses(ProgressService $progress): JsonResponse
    {
        $students = User::query()
            ->where('role', User::ROLE_STUDENT)
            ->whereNotNull('email_verified_at')
            ->with('profile')
            ->withCount('results')
            ->withMax('results', 'created_at')
            ->orderBy('name')
            ->get();
        // Average marks % of each student's tests (a negative total counts as 0), as on the students list.
        $percents = DB::table('test_results')->where('max_score', '>', 0)->whereIn('user_id', $students->pluck('id'))->groupBy('user_id')
            ->selectRaw('user_id, AVG((CASE WHEN score < 0 THEN 0 ELSE score END) * 100.0 / max_score) AS pct')
            ->pluck('pct', 'user_id');

        $byCourse = $students->groupBy(function (User $u) use ($progress) {
            $course = $progress->courseFor($u);

            return $course === null ? 'none' : ($course[0] ? 'class:' : 'entrance:').$course[1];
        });

        $row = fn (User $u) => [
            'id' => (string) $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'mobile' => $u->mobile,
            'testsTaken' => (int) $u->results_count,
            'overallPercent' => isset($percents[$u->id]) ? round((float) $percents[$u->id], 1) : null,
            'lastActiveAt' => ($u->results_max_created_at ? Carbon::parse($u->results_max_created_at) : $u->updated_at)->toIso8601String(),
            'status' => $u->status,
        ];
        $course = fn (string $category, int $id, string $name) => [
            'category' => $category,
            'id' => (string) $id,
            'name' => $name,
            'students' => ($byCourse["{$category}:{$id}"] ?? collect())->map($row)->values()->all(),
        ];

        $courses = [
            ...SchoolClass::query()->orderBy('level')->get()->map(fn (SchoolClass $c) => $course('class', $c->id, $c->name))->all(),
            ...EntranceExam::query()->orderBy('id')->get()->map(fn (EntranceExam $e) => $course('entrance', $e->id, $e->short_name ?: $e->name))->all(),
        ];
        $active = SchoolClass::query()->where('is_active', true)->pluck('id')->map(fn ($id) => "class:{$id}")
            ->merge(EntranceExam::query()->where('is_active', true)->pluck('id')->map(fn ($id) => "entrance:{$id}"))
            ->flip();
        $courses = array_values(array_filter($courses, fn (array $c) => isset($active["{$c['category']}:{$c['id']}"]) || $c['students'] !== []));

        if (isset($byCourse['none'])) {
            $courses[] = ['category' => 'none', 'id' => '0', 'name' => 'No course yet', 'students' => $byCourse['none']->map($row)->values()->all()];
        }

        return $this->ok($courses);
    }

    /** PUT /admin/students/{student}/status { status: active|suspended } — suspending signs the student out. */
    public function updateStudentStatus(Request $request, User $student): JsonResponse
    {
        abort_unless($student->role === User::ROLE_STUDENT, 404);
        $status = $request->validate(['status' => ['required', 'in:active,suspended']])['status'];
        $student->forceFill(['status' => $status])->save();
        if ($status === 'suspended') {
            $student->tokens()->delete();
        }
        self::flushAnalyticsCache();

        return $this->ok(['id' => (string) $student->id, 'status' => $student->status]);
    }

    /** GET /admin/results (?page=&per_page=) */
    public function results(Request $request): JsonResponse
    {
        $query = TestResult::query()->with(['user', 'attempt.test'])->latest('id');
        if ($request->filled('page')) {
            $page = $query->paginate(min(100, max(1, $request->integer('per_page', 50))));

            return response()->json([
                'data' => collect($page->items())->map(fn (TestResult $r) => $this->formatResultRow($r))->values(),
                'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
            ]);
        }

        return $this->ok($query->limit(500)->get()->map(fn (TestResult $r) => $this->formatResultRow($r)));
    }

    /** GET /admin/results/students — one grouped row per student with submitted results, ordered by rank. */
    public function resultStudents(): JsonResponse
    {
        $grouped = TestResult::query()
            ->selectRaw('user_id, COUNT(*) AS tests_count, MAX(id) AS latest_result_id')
            ->whereNotNull('user_id')
            ->groupBy('user_id')
            ->orderByDesc('latest_result_id')
            ->limit(1000)
            ->get();

        $userIds = $grouped->pluck('user_id')->values();
        $users = User::query()
            ->whereIn('id', $userIds)
            ->with(['profile:user_id,current_class,target_exam,active_track'])
            ->get(['id', 'name', 'email', 'mobile', 'status', 'role'])
            ->keyBy('id');

        $activePlans = Subscription::query()->current()->withCount('attempts')->orderBy('id')
            ->whereIn('user_id', $userIds)->get()
            ->filter(fn (Subscription $s) => $s->testsLeft() !== 0)
            ->groupBy('user_id');

        $ranks = $this->courseRanksData($userIds);

        return $this->ok($grouped->map(function ($g) use ($users, $activePlans, $ranks) {
            $u = $users->get($g->user_id);
            $plans = ($activePlans->get($g->user_id) ?? collect())->pluck('plan_name')->filter()->unique()->values()->all();
            $courses = array_values(array_filter([
                $u?->profile?->current_class ? 'Class '.$u->profile->current_class : null,
                $u?->profile?->target_exam,
            ]));
            $rank = $u ? $this->resolveStudentRank($u, $ranks) : null;

            return [
                'userId' => (string) $g->user_id,
                'name' => $u?->name ?? 'Deleted student',
                'email' => $u?->email ?? '',
                'mobile' => $u?->mobile,
                'plans' => $plans,
                'courses' => $courses,
                'testsCount' => (int) $g->tests_count,
                'rank' => $rank,
                'courseRanks' => array_values($ranks['byUserCourse'][(int) $g->user_id] ?? []),
            ];
        })->sortBy(fn ($row) => [
            $row['rank']['position'] ?? PHP_INT_MAX,
            -($row['rank']['avgPct'] ?? -1),
            -$row['testsCount'],
        ])->values());
    }

    /** GET /admin/results/students/{student} — full test result history for one student. */
    public function studentResults(User $student, ProgressService $progress): JsonResponse
    {
        abort_if($student->role !== User::ROLE_STUDENT, 404, 'Student not found.');
        $student->load('profile:user_id,current_class,target_exam,active_track');
        $plans = Subscription::query()->current()->withCount('attempts')
            ->where('user_id', $student->id)->orderBy('id')->get()
            ->filter(fn (Subscription $s) => $s->testsLeft() !== 0)
            ->pluck('plan_name')->filter()->unique()->values()->all();
        $courses = array_values(array_filter([
            $student->profile?->current_class ? 'Class '.$student->profile->current_class : null,
            $student->profile?->target_exam,
        ]));

        $prog = $progress->for($student);
        $rank = $prog['rank'] ? [
            'position' => $prog['rank']['position'],
            'of' => $prog['rank']['of'],
            'courseName' => $prog['course']['name'] ?? null,
        ] : $this->resolveStudentRank($student, $this->courseRanksData(collect([$student->id])));

        $results = TestResult::query()
            ->where('user_id', $student->id)
            ->with(['user', 'attempt.test'])
            ->latest('id')
            ->limit(1000)
            ->get()
            ->map(fn (TestResult $r) => $this->formatResultRow($r))
            ->values();

        return $this->ok([
            'student' => [
                'userId' => (string) $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'mobile' => $student->mobile,
                'plans' => $plans,
                'courses' => $courses,
                'rank' => $rank,
            ],
            'results' => $results,
        ]);
    }

    /** GET /admin/results/attempts/{attempt} — full score breakdown and question-by-question answers for any submitted attempt. */
    public function attemptResult(Request $request, TestAttempt $attempt, AttemptService $attempts): JsonResponse
    {
        $attempts->enforceExpiry($attempt);
        $attempt->refresh();
        if ($attempt->isInProgress() || ! $attempt->result) {
            throw new ApiException(409, 'Result is available only after submission.', 'attempt_in_progress');
        }

        $attempt->load([
            'user:id,name,email,mobile',
            'subscription:id,plan_name',
            'test.subject:id,name',
            'test.schoolClass:id,name',
            'test.entranceExam:id,name,short_name',
            'result',
            'answers.question.options',
            'answers.question.topic',
        ]);

        $answers = $attempt->answers->filter(fn ($a) => $a->question !== null)->values();

        return $this->ok([
            'student' => $attempt->user ? [
                'userId' => (string) $attempt->user->id,
                'name' => $attempt->user->name,
                'email' => $attempt->user->email,
                'mobile' => $attempt->user->mobile,
            ] : null,
            'planName' => $attempt->subscription?->plan_name,
            'result' => (new ResultResource($attempt->result))->resolve($request),
            'questions' => ReviewQuestionResource::collection($answers)->resolve($request),
        ]);
    }

    /**
     * Compute per-course leaderboard rank for all active students in one batched query.
     *
     * @param  Collection<int, int|string>  $userIds
     * @return array{byUserCourse: array<int, array<string, array{position: int, of: int, courseName: ?string, avgPct: float}>>, latestCourse: array<int, string>, classIdByLevel: array<int, int>, examIdByName: array<string, int>}
     */
    private function courseRanksData($userIds): array
    {
        $classNames = SchoolClass::query()->pluck('name', 'id');
        $classIdByLevel = SchoolClass::query()->pluck('id', 'level')->map(fn ($id) => (int) $id)->all();
        $exams = EntranceExam::query()->get(['id', 'name', 'short_name']);
        $examNames = $exams->pluck('short_name', 'id');
        $examIdByName = [];
        foreach ($exams as $ex) {
            $examIdByName[$ex->short_name] = (int) $ex->id;
            $examIdByName[$ex->name] = (int) $ex->id;
        }

        $boardRows = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->where('users.role', User::ROLE_STUDENT)
            ->where('users.status', '!=', 'suspended')
            ->groupBy('users.id', 'tests.class_id', 'tests.entrance_exam_id')
            ->selectRaw('users.id AS user_id, tests.class_id, tests.entrance_exam_id, COUNT(*) AS tests, AVG(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS avg_pct')
            ->get();

        $byCourse = [];
        foreach ($boardRows as $r) {
            $key = $r->class_id ? "c:{$r->class_id}" : ($r->entrance_exam_id ? "e:{$r->entrance_exam_id}" : null);
            if (! $key) {
                continue;
            }
            $byCourse[$key][] = $r;
        }

        $byUserCourse = [];
        foreach ($byCourse as $key => $list) {
            usort($list, function ($a, $b) {
                $cmp = (float) $b->avg_pct <=> (float) $a->avg_pct;
                if ($cmp !== 0) {
                    return $cmp;
                }
                $cmp2 = (int) $b->tests <=> (int) $a->tests;

                return $cmp2 !== 0 ? $cmp2 : ((int) $a->user_id <=> (int) $b->user_id);
            });
            $of = count($list);
            [$kind, $cid] = explode(':', $key);
            $courseName = $kind === 'c' ? ($classNames->get((int) $cid) ?? null) : ($examNames->get((int) $cid) ?? null);
            foreach ($list as $i => $r) {
                $byUserCourse[(int) $r->user_id][$key] = [
                    'category' => $kind === 'c' ? 'class' : 'entrance',
                    'position' => $i + 1,
                    'of' => $of,
                    'courseName' => $courseName,
                    'avgPct' => round((float) $r->avg_pct, 1),
                ];
            }
        }

        $latestCourse = [];
        if ($userIds->isNotEmpty()) {
            $latestRows = DB::table('test_results')
                ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
                ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
                ->whereIn('test_results.user_id', $userIds)
                ->orderByDesc('test_attempts.submitted_at')
                ->orderByDesc('test_results.id')
                ->get(['test_results.user_id', 'tests.class_id', 'tests.entrance_exam_id']);
            foreach ($latestRows as $r) {
                $uid = (int) $r->user_id;
                if (isset($latestCourse[$uid])) {
                    continue;
                }
                if ($r->class_id) {
                    $latestCourse[$uid] = "c:{$r->class_id}";
                } elseif ($r->entrance_exam_id) {
                    $latestCourse[$uid] = "e:{$r->entrance_exam_id}";
                }
            }
        }

        return compact('byUserCourse', 'latestCourse', 'classIdByLevel', 'examIdByName');
    }

    /** @return array{position: int, of: int, courseName: ?string, avgPct: float}|null */
    private function resolveStudentRank(User $u, array $ranks): ?array
    {
        $userCourses = $ranks['byUserCourse'][$u->id] ?? [];
        if (! $userCourses) {
            return null;
        }
        $p = $u->profile;
        $cKey = ($p?->current_class && isset($ranks['classIdByLevel'][(int) $p->current_class])) ? 'c:'.$ranks['classIdByLevel'][(int) $p->current_class] : null;
        $eKey = ($p?->target_exam && isset($ranks['examIdByName'][$p->target_exam])) ? 'e:'.$ranks['examIdByName'][$p->target_exam] : null;

        $preferred = match (true) {
            $p?->active_track === 'class' && $cKey !== null => $cKey,
            $p?->active_track === 'exam' && $eKey !== null => $eKey,
            $cKey !== null => $cKey,
            $eKey !== null => $eKey,
            default => null,
        };

        if ($preferred && isset($userCourses[$preferred])) {
            return $userCourses[$preferred];
        }
        $fallback = $ranks['latestCourse'][$u->id] ?? array_key_first($userCourses);

        return $fallback ? ($userCourses[$fallback] ?? null) : null;
    }

    /** @return array<string, mixed> */
    private function formatResultRow(TestResult $r): array
    {
        return [
            'attemptId' => $r->attempt?->public_id,
            'userId' => (string) $r->user_id,
            'student' => $r->user?->name ?? 'Deleted student',
            'email' => $r->user?->email ?? '',
            'title' => $r->attempt?->test?->title ?? 'Practice test',
            'score' => $r->score,
            'maxScore' => $r->max_score,
            'correct' => (int) $r->correct,
            'incorrect' => (int) $r->incorrect,
            'unattempted' => (int) $r->unattempted,
            'accuracy' => $r->accuracy,
            'timeTakenSeconds' => (int) $r->time_taken_seconds,
            'status' => $r->attempt?->status,
            'focusLosses' => (int) ($r->attempt?->focus_losses ?? 0),
            'lateAnswers' => (int) ($r->attempt?->late_answers ?? 0),
            'submitReason' => $r->attempt?->submit_reason,
            'submittedAt' => $r->attempt?->submitted_at?->toIso8601String(),
        ];
    }

    /** GET /admin/catalog/tree */
    public function catalogTree(): JsonResponse
    {
        // Questions per topic in one grouped count (not one count per topic).
        $counts = QuestionStats::remember('topic-counts', fn () => Question::query()->whereNotNull('topic_id')->groupBy('topic_id')->selectRaw('topic_id, COUNT(*) AS n')->pluck('n', 'topic_id')->map(fn ($n) => (int) $n)->all());
        $subjects = fn ($owner, string $prefix) => $owner->subjects->map(fn ($s) => [
            'id' => "{$prefix}-s{$s->id}", 'name' => $s->name, 'type' => 'subject',
            'children' => $s->topics->map(fn ($t) => [
                'id' => "{$prefix}-t{$t->id}", 'name' => $t->name, 'type' => 'topic', 'questionCount' => $counts[$t->id] ?? 0,
            ])->values()->all(),
        ])->values()->all();

        return $this->ok([
            ...SchoolClass::query()->with('subjects.topics')->orderBy('level')->get()->map(fn ($c) => ['id' => "c{$c->id}", 'name' => $c->name, 'type' => 'class', 'children' => $subjects($c, "c{$c->id}")])->all(),
            ...EntranceExam::query()->with('subjects.topics')->orderBy('id')->get()->map(fn ($e) => ['id' => "e{$e->id}", 'name' => $e->name, 'type' => 'exam', 'children' => $subjects($e, "e{$e->id}")])->all(),
        ]);
    }

    /** GET /admin/adaptive/stats */
    public function adaptiveStats(): JsonResponse
    {
        $settings = DifficultySetting::query()->whereNotNull('subtopic_id')->orderByDesc('sample_size')->limit(500)->get();
        // Names looked up once for all rows (not three queries per row).
        $classes = SchoolClass::query()->whereIn('id', $settings->pluck('class_id')->filter())->pluck('name', 'id');
        $exams = EntranceExam::query()->whereIn('id', $settings->pluck('entrance_exam_id')->filter())->pluck('short_name', 'id');
        $subtopics = Subtopic::query()->with('topic.subject')->findMany($settings->pluck('subtopic_id'))->keyBy('id');

        return $this->ok($settings->map(function (DifficultySetting $d) use ($classes, $exams, $subtopics) {
            $scope = $d->class_id ? ($classes[$d->class_id] ?? null) : ($exams[$d->entrance_exam_id] ?? null);
            $sub = $subtopics->get($d->subtopic_id);

            return [
                'scopeKey' => $d->scope_key,
                // Shown per topic (the internal group is never named).
                'scopeLabel' => "{$scope} · {$sub?->topic->subject->name} · {$sub?->topic->name}",
                'sampleSize' => $d->sample_size,
                'uniqueStudents' => $d->unique_students,
                'correctRate' => (float) ($d->correct_rate ?? 0),
                'distribution' => $d->mix(),
                'recommendation' => $d->last_recommendation ?? 'insufficient_data',
                'lastRecalculatedAt' => $d->recalculated_at?->toIso8601String(),
            ];
        }));
    }

    /** GET /admin/adaptive/config */
    public function adaptiveConfig(AdaptiveConfig $config): JsonResponse
    {
        return $this->ok($this->camel($config->global()));
    }

    /** PUT /admin/adaptive/config */
    public function updateAdaptiveConfig(AdaptiveConfigRequest $request, AdaptiveConfig $config): JsonResponse
    {
        return $this->ok($this->camel($config->update($request->toConfig(), $request->user()->id)));
    }

    private function camel(array $cfg): array
    {
        $keys = ['strategy', 'min_sample_size', 'min_unique_students', 'increase_threshold', 'decrease_threshold', 'max_step', 'window_days', 'personal_weight'];

        return collect($cfg)->only($keys)->mapWithKeys(fn ($v, $k) => [Str::camel($k) => $v])->all();
    }
}
