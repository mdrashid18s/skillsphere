<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Plan;
use App\Models\QuestionReport;
use App\Models\Subscription;
use App\Models\User;
use App\Notifications\StudentMessage;
use App\Services\Subscriptions\SubscriptionService;
use App\Support\LocalTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Super admin reports: revenue, student export and question reports. */
class ReportController extends Controller
{
    /** GET /admin/revenue — packages sold (activated), by month, plan and track. */
    public function revenue(): JsonResponse
    {
        $sold = Subscription::query()->whereNotNull('starts_at')->whereIn('status', [Subscription::ACTIVE, Subscription::CANCELLED])
            ->get(['id', 'plan_name', 'class_id', 'entrance_exam_id', 'amount', 'starts_at', 'paid_at']);

        $months = collect(range(11, 0))->map(fn ($i) => LocalTime::now()->startOfMonth()->subMonths($i));
        $byMonth = $months->map(function (Carbon $m) use ($sold) {
            $in = $sold->filter(fn ($s) => LocalTime::of($s->starts_at)->isSameMonth($m));

            return ['month' => $m->format('Y-m'), 'label' => $m->format('M y'), 'amount' => (int) $in->sum('amount'), 'count' => $in->count()];
        })->values();

        $byPlan = $sold->groupBy('plan_name')->map(fn ($g, $name) => [
            'plan' => $name,
            'category' => $g->first()->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE,
            'count' => $g->count(),
            'amount' => (int) $g->sum('amount'),
        ])->sortByDesc('amount')->values();

        $pending = Subscription::query()->where('status', Subscription::PENDING);

        return $this->ok([
            'totals' => [
                'allTime' => (int) $sold->sum('amount'),
                'thisMonth' => (int) $sold->filter(fn ($s) => LocalTime::of($s->starts_at)->isSameMonth(LocalTime::now()))->sum('amount'),
                'last30Days' => (int) $sold->filter(fn ($s) => $s->starts_at->gte(now()->subDays(30)))->sum('amount'),
                'packagesSold' => $sold->count(),
                'online' => (int) $sold->whereNotNull('paid_at')->sum('amount'),
                'manual' => (int) $sold->whereNull('paid_at')->sum('amount'),
                'refunded' => (int) Subscription::query()->whereNotNull('refunded_at')->sum('refund_amount'),
                'refundCount' => Subscription::query()->whereNotNull('refunded_at')->count(),
                'pendingCount' => (clone $pending)->count(),
                'pendingAmount' => (int) (clone $pending)->sum('amount'),
                'byTrack' => [
                    'class' => (int) $sold->whereNotNull('class_id')->sum('amount'),
                    'entrance' => (int) $sold->whereNull('class_id')->sum('amount'),
                ],
            ],
            'byMonth' => $byMonth->all(),
            'byPlan' => $byPlan->all(),
        ]);
    }

    /** GET /admin/students/export — every student as a CSV file (opens in Excel). */
    public function exportStudents(SubscriptionService $subscriptions): StreamedResponse
    {
        $name = 'students-'.LocalTime::now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel shows Hindi names correctly
            fputcsv($out, ['ID', 'Name', 'Email', 'Mobile', 'City', 'Class', 'Target exam', 'Status', 'Email verified', 'Joined', 'Tests taken', 'Average accuracy %', 'Best score', 'Active packages', 'Last test']);

            User::query()->where('role', User::ROLE_STUDENT)->with('profile')
                ->withCount('attempts')
                ->withAvg('results', 'accuracy')
                ->withMax('results', 'score')
                ->withMax('attempts', 'started_at')
                ->orderBy('id')
                ->chunk(500, function ($users) use ($out) {
                    $packages = Subscription::query()->whereIn('user_id', $users->pluck('id'))->current()->get(['user_id', 'plan_name'])->groupBy('user_id');
                    foreach ($users as $u) {
                        fputcsv($out, [
                            $u->id,
                            $u->name,
                            $u->email,
                            $u->mobile,
                            $u->profile?->city,
                            $u->profile?->current_class,
                            $u->profile?->target_exam,
                            $u->status ?? 'active',
                            $u->email_verified_at ? 'Yes' : 'No',
                            LocalTime::date($u->created_at),
                            $u->attempts_count,
                            $u->results_avg_accuracy !== null ? round((float) $u->results_avg_accuracy, 1) : '',
                            $u->results_max_score ?? '',
                            ($packages[$u->id] ?? collect())->pluck('plan_name')->join(', '),
                            $u->attempts_max_started_at ? LocalTime::date(Carbon::parse($u->attempts_max_started_at)) : '',
                        ]);
                    }
                });
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** GET /admin/question-reports?status=open|resolved|dismissed */
    public function questionReports(Request $request): JsonResponse
    {
        $status = $request->validate(['status' => ['nullable', 'in:open,resolved,dismissed,all']])['status'] ?? 'open';

        $reports = QuestionReport::query()->with(['user:id,name', 'question' => fn ($q) => $q->with('subject:id,name', 'schoolClass:id,name', 'entranceExam:id,short_name')])
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->latest('id')->limit(300)->get();

        return $this->ok([
            'counts' => QuestionReport::query()->select('status', DB::raw('COUNT(*) AS total'))->groupBy('status')->pluck('total', 'status'),
            'items' => $reports->map(fn (QuestionReport $r) => $r->toApi())->all(),
        ]);
    }

    /** PUT /admin/question-reports/{report} { status: resolved|dismissed|open } */
    public function updateQuestionReport(Request $request, QuestionReport $report): JsonResponse
    {
        $status = $request->validate(['status' => ['required', 'in:open,resolved,dismissed']])['status'];
        $wasOpen = $report->status === 'open';
        $report->update([
            'status' => $status,
            'resolved_by' => $status === 'open' ? null : $request->user()->id,
            'resolved_at' => $status === 'open' ? null : now(),
        ]);
        if ($wasOpen && $status === 'resolved') {
            $report->user?->notify(new StudentMessage('report', 'Thanks! The question you reported was fixed', 'Our team checked it and corrected the question.'));
        }

        return $this->ok($report->load('user:id,name', 'question')->toApi());
    }

    /** GET /admin/audit-logs?userId=&entityType=&entityId=&q=&page= — what admins changed. */
    public function auditLogs(Request $request): JsonResponse
    {
        $f = $request->validate([
            'userId' => ['nullable', 'integer'],
            'entityType' => ['nullable', 'string', 'max:60'],
            'entityId' => ['nullable', 'string', 'max:60'],
            'q' => ['nullable', 'string', 'max:80'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $like = isset($f['q']) ? '%'.addcslashes($f['q'], '%_\\').'%' : null;

        $page = AuditLog::query()
            ->when($f['userId'] ?? null, fn ($q, $v) => $q->where('user_id', $v))
            ->when($f['entityType'] ?? null, fn ($q, $v) => $q->where('entity_type', $v))
            ->when($f['entityId'] ?? null, fn ($q, $v) => $q->where('entity_id', $v))
            ->when($like, fn ($q) => $q->where(fn ($w) => $w->where('action', 'like', $like)->orWhere('user_name', 'like', $like)->orWhere('path', 'like', $like)))
            ->orderByDesc('id')->paginate(50);

        return response()->json([
            'data' => collect($page->items())->map(fn (AuditLog $a) => $a->toApi()),
            'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
        ]);
    }
}
