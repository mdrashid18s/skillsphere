<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\QuestionReviewLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Admin → Logs → Reviewer Log: everything reviewers did — published, not published (with the reason),
 * corrected (each changed field, before and after) and deleted (the question as it was) — latest first.
 */
class ReviewLogController extends Controller
{
    /**
     * GET /admin/review/log?reviewer_id=&action=&question_id=&search=&from=&to=&page=
     * meta also has the reviewers (for the filter) and how many of each action match the other filters.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'reviewer_id' => ['nullable', 'integer'],
            'action' => ['nullable', 'in:'.implode(',', [QuestionReviewLog::ACTION_PUBLISHED, QuestionReviewLog::ACTION_REJECTED, QuestionReviewLog::ACTION_EDITED, QuestionReviewLog::ACTION_DELETED])],
            'question_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:200'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
        ]);

        $filtered = fn (): Builder => QuestionReviewLog::query()
            ->when($request->integer('reviewer_id'), fn ($q, $v) => $q->where('reviewer_id', $v))
            ->when($request->integer('question_id'), fn ($q, $v) => $q->where('question_id', $v))
            ->when(trim($request->string('search')->toString()), fn ($q, $v) => $q->whereHas('question', fn ($qq) => $qq->where('text', 'like', '%'.addcslashes($v, '%_\\').'%')))
            ->when($request->date('from'), fn ($q, Carbon $v) => $q->where('created_at', '>=', $v->startOfDay()))
            ->when($request->date('to'), fn ($q, Carbon $v) => $q->where('created_at', '<=', $v->endOfDay()));

        $page = $filtered()
            ->when($request->string('action')->toString(), fn ($q, $v) => $q->where('action', $v))
            ->with(['reviewer:id,name,role', 'question' => fn ($q) => $q->with(['subject:id,name', 'topic:id,name', 'schoolClass:id,name', 'entranceExam:id,short_name'])])
            ->latest('created_at')->latest('id')
            ->paginate(min(50, $request->integer('per_page', 20)));

        return response()->json([
            'data' => collect($page->items())->map(fn (QuestionReviewLog $log) => $this->present($log)),
            'meta' => [
                'page' => $page->currentPage(),
                'perPage' => $page->perPage(),
                'total' => $page->total(),
                'counts' => $filtered()->selectRaw('action, count(*) as n')->groupBy('action')->pluck('n', 'action')->map(fn ($n) => (int) $n),
                'reviewers' => User::query()
                    ->whereIn('id', QuestionReviewLog::query()->whereNotNull('reviewer_id')->distinct()->select('reviewer_id'))
                    ->orderBy('name')->get(['id', 'name'])
                    ->map(fn (User $u) => ['id' => (string) $u->id, 'name' => $u->name]),
            ],
        ]);
    }

    /** @return array<string, mixed> */
    private function present(QuestionReviewLog $log): array
    {
        $q = $log->question;

        return [
            'id' => (string) $log->id,
            'action' => $log->action,
            'reason' => $log->reason,
            // null: an older entry, from before the log kept the details.
            'changes' => $log->changes,
            'createdAt' => $log->created_at?->toIso8601String(),
            'reviewer' => $log->reviewer ? ['id' => (string) $log->reviewer->id, 'name' => $log->reviewer->name, 'role' => $log->reviewer->role] : null,
            'question' => $q ? [
                'id' => (string) $q->id,
                'text' => Str::limit(trim(preg_replace('/\s+/u', ' ', strip_tags((string) $q->text)) ?? ''), 180),
                'course' => $q->schoolClass?->name ?? $q->entranceExam?->short_name,
                'subject' => $q->subject?->name,
                'topic' => $q->topic?->name,
                'status' => $q->status,
                'deleted' => $q->trashed(),
            ] : null,
        ];
    }
}
