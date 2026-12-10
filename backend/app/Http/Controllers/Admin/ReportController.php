<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\QuestionReport;
use App\Models\Subscription;
use App\Models\User;
use App\Notifications\StudentMessage;
use App\Services\Subscriptions\RevenueService;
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
    /** GET /admin/revenue — delegates to RevenueService (integer-paise verified payment ledger). */
    public function revenue(RevenueService $revenue): JsonResponse
    {
        return $this->ok($revenue->summary());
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
}
