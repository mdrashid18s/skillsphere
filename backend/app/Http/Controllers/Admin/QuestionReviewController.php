<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Controllers\PublicCatalogController;
use App\Http\Requests\Admin\PublishQuestionRequest;
use App\Http\Requests\Admin\QuestionRequest;
use App\Http\Requests\Admin\RejectQuestionRequest;
use App\Models\Question;
use App\Models\QuestionReviewLog;
use App\Models\Subject;
use App\Services\Testing\QuestionBankService;
use App\Services\Testing\ReviewAssigner;
use App\Support\QuestionChanges;
use App\Support\QuestionStats;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * The reviewer's desk: questions waiting for review are read and either published — only then do
 * students get them — or sent back with the reason they were not published. A reviewer can also correct
 * or delete a question (published or not) as long as it has not been used in a test.
 */
class QuestionReviewController extends Controller
{
    public function __construct(private readonly QuestionBankService $bank, private readonly ReviewAssigner $assigner) {}

    /**
     * The questions waiting for review that this user sees: a reviewer, only those given to them; the
     * super admin (and anyone who cannot publish), all of them. Call ReviewAssigner::assignWaiting() first,
     * once per request, so that waiting questions without a reviewer are shared out.
     *
     * @return Builder<Question>
     */
    private function waiting(Request $request): Builder
    {
        $user = $request->user();

        return Question::query()->where('status', Question::STATUS_REVIEW)
            ->when($this->assigner->reviewsOwnShare($user), fn ($q) => $q->where('assigned_to', $user->id));
    }

    /**
     * GET /admin/review/questions?state=pending|rejected|published&search=&subject_id=&page=
     * pending: waiting (a reviewer's own share), oldest first. rejected / published: reviewed, latest first.
     */
    public function index(Request $request): JsonResponse
    {
        $state = $request->string('state')->toString() ?: 'pending';
        if ($state === 'pending') {
            $this->assigner->assignWaiting();
        }
        $page = ($state === 'pending' ? $this->waiting($request) : Question::query())
            ->with(['options', 'subject', 'topic', 'schoolClass', 'entranceExam', 'author:id,name', 'reviewer:id,name', 'assignee:id,name'])
            ->withUsage()
            ->when($state === 'pending', fn ($q) => $q->orderBy('submitted_at')->orderBy('id'))
            ->when($state === 'rejected', fn ($q) => $q->where('status', Question::STATUS_REJECTED)->latest('reviewed_at'))
            ->when($state === 'published', fn ($q) => $q->where('status', Question::STATUS_ACTIVE)->whereNotNull('reviewed_at')->latest('reviewed_at'))
            ->when($request->integer('subject_id'), fn ($q, $v) => $q->where('subject_id', $v))
            ->when(trim($request->string('search')->toString()), fn ($q, $v) => $q->where('text', 'like', '%'.addcslashes($v, '%_\\').'%'))
            ->paginate(min(50, $request->integer('per_page', 20)));

        return response()->json([
            'data' => collect($page->items())->map(fn ($q) => $this->bank->present($q)),
            'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /** GET /admin/review/summary — how many are waiting (a reviewer's own share), not published and published today. */
    public function summary(Request $request): JsonResponse
    {
        $this->assigner->assignWaiting();

        return $this->ok([
            'pending' => $this->waiting($request)->count(),
            'rejected' => Question::query()->where('status', Question::STATUS_REJECTED)->count(),
            'publishedToday' => Question::query()->where('status', Question::STATUS_ACTIVE)->where('reviewed_at', '>=', today())->count(),
        ]);
    }

    /**
     * GET /admin/review/dashboard — the reviewer's dashboard: how many questions came in, are waiting,
     * were published and were not published (all reviewers, and by the signed-in reviewer), the last
     * 14 days, where the waiting questions are, and the latest questions sent back with their reasons.
     */
    public function dashboard(Request $request): JsonResponse
    {
        $this->assigner->assignWaiting();
        $me = $request->user()->id;
        $today = today();
        $weekAgo = today()->subDays(6);
        $count = fn (string $status) => Question::query()->where('status', $status);
        $decisions = fn (?int $by, $since) => QuestionReviewLog::query()
            ->when($by, fn ($q) => $q->where('reviewer_id', $by))
            ->when($since, fn ($q) => $q->where('created_at', '>=', $since))
            ->selectRaw('action, count(*) as n')->groupBy('action')->pluck('n', 'action');
        $split = fn ($rows) => ['published' => (int) ($rows[QuestionReviewLog::ACTION_PUBLISHED] ?? 0), 'rejected' => (int) ($rows[QuestionReviewLog::ACTION_REJECTED] ?? 0)];

        $sent = Question::query()
            ->where('submitted_at', '>=', today()->subDays(13))
            ->selectRaw('DATE(submitted_at) as day, count(*) as n')
            ->groupBy('day')->pluck('n', 'day');

        // Waiting: a reviewer's own share (the "All questions" status counts stay for the whole bank).
        $waitingBySubject = $this->waiting($request)
            ->selectRaw('subject_id, count(*) as n, min(submitted_at) as oldest')
            ->groupBy('subject_id')->orderByDesc('n')->limit(8)->get();
        $subjects = Subject::query()->with(['schoolClass', 'entranceExam'])->findMany($waitingBySubject->pluck('subject_id'))->keyBy('id');

        $problems = $count(Question::STATUS_REJECTED)
            ->with(['subject', 'topic', 'schoolClass', 'entranceExam', 'author:id,name', 'reviewer:id,name'])
            ->latest('reviewed_at')->limit(6)->get();

        // Every status in one grouped count, kept until a question changes (publish / reject / edit all flush it).
        $byStatus = QuestionStats::remember('status-counts', fn () => Question::query()->groupBy('status')->selectRaw('status, COUNT(*) AS n')->pluck('n', 'status')->map(fn ($n) => (int) $n)->all());

        return $this->ok([
            'totals' => [
                'pending' => $this->waiting($request)->count(),
                // Waiting in the whole bank, every reviewer's share (the "All questions" chart).
                'inReview' => $byStatus[Question::STATUS_REVIEW] ?? 0,
                'sentToday' => (int) ($sent[$today->toDateString()] ?? 0),
                'sentThisWeek' => (int) $sent->filter(fn ($n, $day) => $day >= $weekAgo->toDateString())->sum(),
                'published' => $byStatus[Question::STATUS_ACTIVE] ?? 0,
                'rejected' => $byStatus[Question::STATUS_REJECTED] ?? 0,
                'drafts' => $byStatus[Question::STATUS_DRAFT] ?? 0,
                'oldestWaitingAt' => $this->waiting($request)->min('submitted_at'),
            ],
            'decisions' => [
                'today' => $split($decisions(null, $today)),
                'week' => $split($decisions(null, $weekAgo)),
            ],
            'mine' => [
                'today' => $split($decisions($me, $today)),
                'week' => $split($decisions($me, $weekAgo)),
                'all' => $split($decisions($me, null)),
            ],
            'daily' => $this->dailyCounts(today()->subDays(29), today()),
            'firstYear' => $this->firstYear(),
            'waitingBySubject' => $waitingBySubject->map(fn ($row) => [
                'subjectId' => (string) $row->subject_id,
                'subject' => $subjects->get($row->subject_id)?->name ?? '—',
                'course' => $subjects->get($row->subject_id)?->ownerName(),
                'count' => (int) $row->n,
                'oldest' => $row->oldest ? Carbon::parse($row->oldest)->toIso8601String() : null,
            ])->values(),
            'problems' => $problems->map(fn (Question $q) => [
                'id' => (string) $q->id,
                'text' => Str::limit(trim(strip_tags((string) $q->text)), 160),
                'course' => $q->schoolClass?->name ?? $q->entranceExam?->short_name,
                'subject' => $q->subject?->name,
                'topic' => $q->topic?->name,
                'reason' => $q->review_note,
                'author' => $q->author?->name,
                'reviewedBy' => $q->reviewer?->name,
                'reviewedAt' => $q->reviewed_at?->toIso8601String(),
            ])->values(),
        ]);
    }

    /**
     * GET /admin/review/daily?from=Y-m-d&to=Y-m-d[&by=month] — received / published / sent back counts
     * per day for a range of at most 92 days, ending today at the latest; with by=month, per month
     * (the date is the month's 1st) for any range, e.g. the chart's "All time".
     */
    public function daily(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['required', 'date_format:Y-m-d', 'after_or_equal:2000-01-01', 'before_or_equal:to'],
            'to' => ['required', 'date_format:Y-m-d', 'before_or_equal:'.today()->toDateString()],
            'by' => ['nullable', 'in:day,month'],
        ]);
        $from = Carbon::parse($data['from'])->startOfDay();
        $to = Carbon::parse($data['to'])->startOfDay();
        $days = $this->dailyCounts($from, $to, ($data['by'] ?? 'day') === 'day' ? 92 : null);
        if (($data['by'] ?? 'day') === 'day') {
            return $this->ok(['daily' => $days]);
        }

        $months = [];
        foreach ($days as $day) {
            $month = substr($day['date'], 0, 7).'-01';
            $months[$month] ??= ['date' => $month, 'sent' => 0, 'published' => 0, 'rejected' => 0];
            foreach (['sent', 'published', 'rejected'] as $count) {
                $months[$month][$count] += $day[$count];
            }
        }

        return $this->ok(['daily' => array_values($months)]);
    }

    /**
     * One row per day from `$from` to `$to`, both included; refused when more than `$maxDays` apart.
     *
     * @return list<array{date: string, sent: int, published: int, rejected: int}>
     */
    private function dailyCounts(Carbon $from, Carbon $to, ?int $maxDays = null): array
    {
        if ($maxDays !== null && $from->diffInDays($to) > $maxDays) {
            throw ValidationException::withMessages(['from' => 'Pick at most 3 months at a time.']);
        }
        $until = $to->copy()->addDay();

        $decided = QuestionReviewLog::query()
            ->where('created_at', '>=', $from)->where('created_at', '<', $until)
            ->selectRaw('DATE(created_at) as day, action, count(*) as n')
            ->groupBy('day', 'action')->get()
            ->groupBy('day');
        $sent = Question::query()
            ->where('submitted_at', '>=', $from)->where('submitted_at', '<', $until)
            ->selectRaw('DATE(submitted_at) as day, count(*) as n')
            ->groupBy('day')->pluck('n', 'day');

        $rows = [];
        for ($day = $from->copy(); $day->lte($to); $day->addDay()) {
            $date = $day->toDateString();
            $actions = ($decided[$date] ?? collect())->pluck('n', 'action');
            $rows[] = [
                'date' => $date,
                'sent' => (int) ($sent[$date] ?? 0),
                'published' => (int) ($actions[QuestionReviewLog::ACTION_PUBLISHED] ?? 0),
                'rejected' => (int) ($actions[QuestionReviewLog::ACTION_REJECTED] ?? 0),
            ];
        }

        return $rows;
    }

    /** The first year with a question sent for review or a review decision (this year when there is none yet). */
    private function firstYear(): int
    {
        $dates = array_filter([Question::query()->min('submitted_at'), QuestionReviewLog::query()->min('created_at')]);

        return $dates ? min(array_map(fn ($d) => Carbon::parse($d)->year, $dates)) : today()->year;
    }

    /** POST /admin/review/questions/{question}/publish { note? } — the question goes live; the note is kept in the Reviewer Log. */
    public function publish(PublishQuestionRequest $request, Question $question): JsonResponse
    {
        $this->ensureWaiting($question);
        $this->ensureMine($request, $question);
        DB::transaction(function () use ($request, $question) {
            $question->forceFill([
                'status' => Question::STATUS_ACTIVE,
                'needs_review' => false,
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'review_note' => null,
            ])->save();
            $this->log($question, $request->user()->id, QuestionReviewLog::ACTION_PUBLISHED, $request->validated('note'));
        });
        $this->flushCaches();

        return $this->ok($this->bank->present($question->fresh()));
    }

    /** POST /admin/review/questions/{question}/reject { reason } — not published; the writer sees the reason. */
    public function reject(RejectQuestionRequest $request, Question $question): JsonResponse
    {
        $this->ensureWaiting($question);
        $this->ensureMine($request, $question);
        DB::transaction(function () use ($request, $question) {
            $question->forceFill([
                'status' => Question::STATUS_REJECTED,
                'needs_review' => true,
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'review_note' => $request->validated('reason'),
            ])->save();
            $this->log($question, $request->user()->id, QuestionReviewLog::ACTION_REJECTED, $request->validated('reason'));
        });
        $this->flushCaches();

        return $this->ok($this->bank->present($question->fresh()));
    }

    /** GET /admin/review/questions/{question} — one question for the reviewer's editor, with whether it is locked. */
    public function show(Request $request, Question $question): JsonResponse
    {
        $this->ensureMine($request, $question);

        return $this->ok($this->presentWithUsage($question));
    }

    /**
     * PUT /admin/review/questions/{question} — the reviewer corrects a question (any status) that has
     * not been used in a test. It keeps its status: a live question stays live, a waiting one keeps waiting.
     */
    public function update(QuestionRequest $request, Question $question): JsonResponse
    {
        $this->ensureMine($request, $question);
        DB::transaction(function () use ($request, $question) {
            $this->ensureNotUsed(Question::query()->lockForUpdate()->findOrFail($question->id), 'edited');
            $before = QuestionChanges::snapshot($question);
            $this->bank->save($request->validated(), $question, null, byReviewer: true);
            $changes = QuestionChanges::diff($before, QuestionChanges::snapshot($question));
            // Saved without changing anything: nothing to log.
            if ($changes) {
                $this->log($question, $request->user()->id, QuestionReviewLog::ACTION_EDITED, changes: $changes);
            }
        });
        $this->flushCaches();

        return $this->ok($this->presentWithUsage($question->fresh()));
    }

    /** DELETE /admin/review/questions/{question} — published or not, only while it has not been used in a test. */
    public function destroy(Request $request, Question $question): JsonResponse
    {
        $this->ensureMine($request, $question);
        DB::transaction(function () use ($request, $question) {
            $this->ensureNotUsed(Question::query()->lockForUpdate()->findOrFail($question->id), 'deleted');
            $this->log($question, $request->user()->id, QuestionReviewLog::ACTION_DELETED, changes: QuestionChanges::removed(QuestionChanges::snapshot($question)));
            $question->delete();
        });
        $this->flushCaches();

        return response()->json(null, 204);
    }

    private function presentWithUsage(Question $question): array
    {
        return $this->bank->present($question->loadCount(['testQuestions as used_in_papers_count', 'studentAnswers as used_in_attempts_count']));
    }

    /** A question already used in a test stays as it is: results and past tests refer to it. */
    private function ensureNotUsed(Question $question, string $what): void
    {
        if ($question->isUsedInTests()) {
            throw new ApiException(409, "This question has already been used in a test, so it can't be {$what}.", 'question_in_use');
        }
    }

    /** @param  list<array<string, mixed>>|null  $changes  see QuestionChanges */
    private function log(Question $question, int $reviewerId, string $action, ?string $reason = null, ?array $changes = null): void
    {
        QuestionReviewLog::query()->create(['question_id' => $question->id, 'reviewer_id' => $reviewerId, 'action' => $action, 'reason' => $reason, 'changes' => $changes]);
    }

    private function ensureWaiting(Question $question): void
    {
        if ($question->status !== Question::STATUS_REVIEW) {
            throw new ApiException(409, 'This question is not waiting for review any more (someone may have reviewed or changed it).', 'not_in_review');
        }
    }

    /** A waiting question is reviewed only by the reviewer it was given to (the super admin: any). */
    private function ensureMine(Request $request, Question $question): void
    {
        $user = $request->user();
        if ($question->status === Question::STATUS_REVIEW && $this->assigner->reviewsOwnShare($user)) {
            $this->assigner->assign($question);
            if ((int) $question->assigned_to !== (int) $user->id) {
                throw new ApiException(403, 'This question is with another reviewer.', 'assigned_elsewhere');
            }
        }
    }

    private function flushCaches(): void
    {
        AdminController::flushAnalyticsCache();
        PublicCatalogController::flushCache();
    }
}
