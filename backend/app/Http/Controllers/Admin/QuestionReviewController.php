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
use App\Support\QuestionChanges;
use App\Support\QuestionStats;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The reviewer's desk: questions waiting for review are read and either published — only then do
 * students get them — or sent back with the reason they were not published. A reviewer can also correct
 * or delete a question (published or not) as long as it has not been used in a test.
 */
class QuestionReviewController extends Controller
{
    public function __construct(private readonly QuestionBankService $bank) {}

    /**
     * GET /admin/review/questions?state=pending|rejected|published&search=&subject_id=&page=
     * pending: waiting, oldest first. rejected / published: reviewed, latest first.
     */
    public function index(Request $request): JsonResponse
    {
        $state = $request->string('state')->toString() ?: 'pending';
        $page = Question::query()
            ->with(['options', 'subject', 'topic', 'schoolClass', 'entranceExam', 'author:id,name', 'reviewer:id,name'])
            ->withUsage()
            ->when($state === 'pending', fn ($q) => $q->where('status', Question::STATUS_REVIEW)->orderBy('submitted_at')->orderBy('id'))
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

    /** GET /admin/review/summary — how many are waiting, not published and published today. */
    public function summary(): JsonResponse
    {
        return $this->ok([
            'pending' => Question::query()->where('status', Question::STATUS_REVIEW)->count(),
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
        $me = $request->user()->id;
        $today = today();
        $weekAgo = today()->subDays(6);
        $count = fn (string $status) => Question::query()->where('status', $status);
        $decisions = fn (?int $by, $since) => QuestionReviewLog::query()
            ->when($by, fn ($q) => $q->where('reviewer_id', $by))
            ->when($since, fn ($q) => $q->where('created_at', '>=', $since))
            ->selectRaw('action, count(*) as n')->groupBy('action')->pluck('n', 'action');
        $split = fn ($rows) => ['published' => (int) ($rows[QuestionReviewLog::ACTION_PUBLISHED] ?? 0), 'rejected' => (int) ($rows[QuestionReviewLog::ACTION_REJECTED] ?? 0)];

        $daily = QuestionReviewLog::query()
            ->where('created_at', '>=', today()->subDays(13))
            ->selectRaw('DATE(created_at) as day, action, count(*) as n')
            ->groupBy('day', 'action')->get()
            ->groupBy('day');
        $sent = Question::query()
            ->where('submitted_at', '>=', today()->subDays(13))
            ->selectRaw('DATE(submitted_at) as day, count(*) as n')
            ->groupBy('day')->pluck('n', 'day');

        $waitingBySubject = $count(Question::STATUS_REVIEW)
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
                'pending' => $byStatus[Question::STATUS_REVIEW] ?? 0,
                'sentToday' => (int) ($sent[$today->toDateString()] ?? 0),
                'sentThisWeek' => (int) $sent->filter(fn ($n, $day) => $day >= $weekAgo->toDateString())->sum(),
                'published' => $byStatus[Question::STATUS_ACTIVE] ?? 0,
                'rejected' => $byStatus[Question::STATUS_REJECTED] ?? 0,
                'drafts' => $byStatus[Question::STATUS_DRAFT] ?? 0,
                'oldestWaitingAt' => $count(Question::STATUS_REVIEW)->min('submitted_at'),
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
            'daily' => collect(range(13, 0))->map(function (int $ago) use ($daily, $sent) {
                $day = today()->subDays($ago)->toDateString();
                $rows = ($daily[$day] ?? collect())->pluck('n', 'action');

                return ['date' => $day, 'sent' => (int) ($sent[$day] ?? 0)] + [
                    'published' => (int) ($rows[QuestionReviewLog::ACTION_PUBLISHED] ?? 0),
                    'rejected' => (int) ($rows[QuestionReviewLog::ACTION_REJECTED] ?? 0),
                ];
            })->values(),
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

    /** POST /admin/review/questions/{question}/publish { note? } — the question goes live; the note is kept in the Reviewer Log. */
    public function publish(PublishQuestionRequest $request, Question $question): JsonResponse
    {
        $this->ensureWaiting($question);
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
    public function show(Question $question): JsonResponse
    {
        return $this->ok($this->presentWithUsage($question));
    }

    /**
     * PUT /admin/review/questions/{question} — the reviewer corrects a question (any status) that has
     * not been used in a test. It keeps its status: a live question stays live, a waiting one keeps waiting.
     */
    public function update(QuestionRequest $request, Question $question): JsonResponse
    {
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

    private function flushCaches(): void
    {
        AdminController::flushAnalyticsCache();
        PublicCatalogController::flushCache();
    }
}
