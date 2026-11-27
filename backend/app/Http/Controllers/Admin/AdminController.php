<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdaptiveConfigRequest;
use App\Http\Requests\Admin\SkillWeightsRequest;
use App\Models\DifficultySetting;
use App\Models\EntranceExam;
use App\Models\PerformanceAnalytic;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\SkillScore;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\TestResult;
use App\Models\User;
use App\Services\AdaptiveEngine\AdaptiveConfig;
use App\Services\Scoring\SkillScoreService;
use App\Services\Subscriptions\SubscriptionService;
use App\Support\LocalTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Read/config endpoints for the admin panel. Each route carries its own permission middleware. */
class AdminController extends Controller
{
    /** GET /admin/analytics */
    public function analytics(): JsonResponse
    {
        $since = LocalTime::now()->subDays(29)->startOfDay();
        $daily = PerformanceAnalytic::query()->where('dimension', 'platform')->where('date', '>=', $since)->orderBy('date')->get()->keyBy(fn ($r) => $r->date->toDateString());
        $days = collect(range(0, 29))->map(fn ($i) => $since->copy()->addDays($i))->map(fn ($d) => ['date' => $d->toIso8601String(), 'attempts' => (int) ($daily[$d->toDateString()]->attempts ?? 0)]);

        $subjects = PerformanceAnalytic::query()->where('dimension', 'subject')->where('date', '>=', $since)
            ->selectRaw('dimension_id, SUM(questions_correct) AS c, SUM(questions_answered) AS a')->groupBy('dimension_id')->get();
        $names = Subject::query()->pluck('name', 'id');

        return $this->ok([
            'totals' => [
                'students' => User::query()->where('role', User::ROLE_STUDENT)->count(),
                'questions' => Question::query()->count(),
                'attempts' => $days->sum('attempts'),
                'avgAccuracy' => (int) round(TestResult::query()->where('created_at', '>=', $since)->avg('accuracy') ?? 0),
                'activeSubscribers' => Subscription::query()->current()->distinct()->count('user_id'),
                'pendingRequests' => Subscription::query()->where('status', Subscription::PENDING)->count(),
            ],
            'attemptsByDay' => $days->values(),
            'subjectAccuracy' => $subjects->map(fn ($s) => ['subject' => $names[$s->dimension_id] ?? '—', 'accuracy' => $s->a ? (int) round($s->c / $s->a * 100) : 0])->values(),
            'difficultyMix' => collect(Question::DIFFICULTIES)->mapWithKeys(fn ($d) => [$d => Question::query()->where('difficulty', $d)->count()]),
        ]);
    }

    /** GET /admin/students */
    public function students(SubscriptionService $subscriptions): JsonResponse
    {
        $scores = SkillScore::query()->where('level', SkillScore::OVERALL)->pluck('score', 'user_id');
        $active = Subscription::query()->current()->withCount('attempts')->orderBy('id')->get()->filter(fn (Subscription $s) => $s->testsLeft() !== 0)->groupBy('user_id');
        $pending = Subscription::query()->where('status', Subscription::PENDING)->get()->groupBy('user_id');
        $freeLimit = $subscriptions->freeTestLimit();
        $byTrack = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->selectRaw('test_attempts.user_id AS uid, SUM(CASE WHEN tests.class_id IS NOT NULL THEN 1 ELSE 0 END) AS c, SUM(CASE WHEN tests.class_id IS NULL THEN 1 ELSE 0 END) AS e')
            ->groupBy('test_attempts.user_id')->get()->keyBy('uid');
        // Free tests cover only the track of each student's first test.
        $firstTrack = DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->whereIn('test_attempts.id', DB::table('test_attempts')->selectRaw('MIN(id)')->groupBy('user_id'))
            ->get(['test_attempts.user_id', 'tests.class_id'])->mapWithKeys(fn ($r) => [$r->user_id => $r->class_id ? 'class' : 'entrance']);

        return $this->ok(User::query()->where('role', User::ROLE_STUDENT)
            ->withCount(['results', 'attempts'])->withMax('results', 'created_at')->latest('id')->limit(1000)->get()
            ->map(fn (User $u) => [
                'id' => (string) $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'mobile' => $u->mobile,
                'verified' => $u->isVerified(),
                'testsTaken' => $u->results_count,
                'testsStarted' => $u->attempts_count,
                'freeTrack' => $firstTrack[$u->id] ?? null,
                'freeTestsLeft' => max(0, $freeLimit + (int) $u->bonus_free_tests - (int) (isset($firstTrack[$u->id]) ? ($firstTrack[$u->id] === 'class' ? $byTrack[$u->id]->c : $byTrack[$u->id]->e) : 0)),
                'plans' => ($active[$u->id] ?? collect())->map(fn (Subscription $s) => ['planName' => $s->plan_name, 'testsLeft' => $s->testsLeft(), 'endsAt' => $s->ends_at?->toIso8601String()])->values(),
                'pendingPlans' => ($pending[$u->id] ?? collect())->pluck('plan_name')->values(),
                'skillScore' => (int) ($scores[$u->id] ?? 0),
                'lastActiveAt' => ($u->results_max_created_at ? Carbon::parse($u->results_max_created_at) : $u->updated_at)->toIso8601String(),
                'status' => $u->status,
            ]));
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

        return $this->ok(['id' => (string) $student->id, 'status' => $student->status]);
    }

    /** GET /admin/results */
    public function results(): JsonResponse
    {
        return $this->ok(TestResult::query()->with(['user', 'attempt.test'])
            ->latest('id')->limit(500)->get()->map(fn (TestResult $r) => [
                'attemptId' => $r->attempt->public_id,
                'student' => $r->user->name,
                'email' => $r->user->email,
                'title' => $r->attempt->test->title,
                'score' => $r->score,
                'maxScore' => $r->max_score,
                'accuracy' => $r->accuracy,
                'status' => $r->attempt->status,
                'focusLosses' => (int) $r->attempt->focus_losses,
                'lateAnswers' => (int) $r->attempt->late_answers,
                'submitReason' => $r->attempt->submit_reason,
                'submittedAt' => $r->attempt->submitted_at->toIso8601String(),
            ]));
    }

    /** GET /admin/catalog/tree */
    public function catalogTree(): JsonResponse
    {
        $subjects = fn ($owner, string $prefix) => $owner->subjects()->with('topics.subtopics')->get()->map(fn ($s) => [
            'id' => "{$prefix}-s{$s->id}", 'name' => $s->name, 'type' => 'subject',
            'children' => $s->topics->map(fn ($t) => [
                'id' => "{$prefix}-t{$t->id}", 'name' => $t->name, 'type' => 'topic',
                'children' => $t->subtopics->map(fn ($st) => ['id' => "{$prefix}-st{$st->id}", 'name' => $st->name, 'type' => 'subtopic', 'questionCount' => $st->questions()->count()])->values()->all(),
            ])->values()->all(),
        ])->values()->all();

        return $this->ok([
            ...SchoolClass::query()->orderBy('level')->get()->map(fn ($c) => ['id' => "c{$c->id}", 'name' => $c->name, 'type' => 'class', 'children' => $subjects($c, "c{$c->id}")])->all(),
            ...EntranceExam::query()->orderBy('id')->get()->map(fn ($e) => ['id' => "e{$e->id}", 'name' => $e->name, 'type' => 'exam', 'children' => $subjects($e, "e{$e->id}")])->all(),
        ]);
    }

    /** GET /admin/adaptive/stats */
    public function adaptiveStats(): JsonResponse
    {
        return $this->ok(DifficultySetting::query()->whereNotNull('subtopic_id')->orderByDesc('sample_size')->limit(500)->get()->map(function (DifficultySetting $d) {
            $scope = $d->class_id ? SchoolClass::query()->find($d->class_id)?->name : EntranceExam::query()->find($d->entrance_exam_id)?->short_name;
            $sub = Subtopic::query()->with('topic.subject')->find($d->subtopic_id);

            return [
                'scopeKey' => $d->scope_key,
                'scopeLabel' => "{$scope} · {$sub?->topic->subject->name} · {$sub?->topic->name} · {$sub?->name}",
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

    /** GET /admin/skill-config */
    public function skillWeights(SkillScoreService $skill): JsonResponse
    {
        return $this->ok($skill->weights());
    }

    /** PUT /admin/skill-config */
    public function updateSkillWeights(SkillWeightsRequest $request, SkillScoreService $skill): JsonResponse
    {
        return $this->ok($skill->updateWeights($request->validated(), $request->user()->id));
    }

    private function camel(array $cfg): array
    {
        $keys = ['strategy', 'min_sample_size', 'min_unique_students', 'increase_threshold', 'decrease_threshold', 'max_step', 'window_days', 'personal_weight'];

        return collect($cfg)->only($keys)->mapWithKeys(fn ($v, $k) => [Str::camel($k) => $v])->all();
    }
}
