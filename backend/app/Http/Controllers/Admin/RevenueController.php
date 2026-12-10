<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\Subscriptions\RazorpaySyncService;
use App\Services\Subscriptions\RevenueService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Super Admin Revenue Management, Payment Tracking, Analytics Graphs, Manual Razorpay Sync & Reports.
 */
class RevenueController extends Controller
{
    public function __construct(
        private readonly RevenueService $revenue,
        private readonly RazorpaySyncService $sync,
    ) {}

    /** GET /admin/revenue — summary KPI cards, top plans, track split & legacy compatibility totals. */
    public function summary(): JsonResponse
    {
        return $this->ok($this->revenue->summary());
    }

    /** GET /admin/revenue/analytics — interactive revenue graph (shared between Revenue page & Admin Dashboard). */
    public function analytics(Request $request): JsonResponse
    {
        $v = $request->validate([
            'preset' => ['nullable', Rule::in(['today', '7d', 'this_month', 'last_month', 'this_year', 'custom', 'month'])],
            'granularity' => ['nullable', Rule::in(['daily', 'monthly', 'yearly'])],
            'month' => ['nullable', 'regex:/^\d{4}-\d{2}$/'],
            'year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'compareMonth' => ['nullable', 'regex:/^\d{4}-\d{2}$/'],
        ]);

        return $this->ok($this->revenue->analytics($v));
    }

    /** GET /admin/revenue/payments — searchable, filterable, sortable student-wise payments table. */
    public function payments(Request $request): JsonResponse
    {
        $v = $this->validatePaymentFilters($request, withPaging: true);

        return $this->ok($this->revenue->payments($v));
    }

    /** GET /admin/revenue/payments/{payment} — detailed transaction info + timeline + webhook events. */
    public function show(Payment $payment): JsonResponse
    {
        return $this->ok($this->revenue->paymentDetail($payment));
    }

    /** POST /admin/revenue/sync — manual "Refresh Payment Status" directly querying Razorpay for pending tx. */
    public function sync(Request $request): JsonResponse
    {
        return $this->ok($this->sync->syncPending($request->user()->id, 'manual'));
    }

    /** GET /admin/revenue/export?report=transactions|monthly|daily|student|pending|failed|plan&format=csv|excel */
    public function export(Request $request): StreamedResponse
    {
        $v = $this->validatePaymentFilters($request, withPaging: false);
        $extra = $request->validate([
            'report' => ['nullable', Rule::in(['transactions', 'monthly', 'daily', 'student', 'pending', 'failed', 'plan'])],
            'format' => ['nullable', Rule::in(['csv', 'excel'])],
        ]);

        $format = $extra['format'] ?? 'csv';
        $report = $extra['report'] ?? 'transactions';
        $table = $this->revenue->exportData($report, $v);

        if ($format === 'excel') {
            return response()->streamDownload(function () use ($table) {
                echo "\xEF\xBB\xBF";
                echo '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">';
                echo '<thead><tr>';
                foreach ($table['headers'] as $h) {
                    echo '<th>'.htmlspecialchars((string) $h, ENT_QUOTES, 'UTF-8').'</th>';
                }
                echo '</tr></thead><tbody>';
                foreach ($table['rows'] as $row) {
                    echo '<tr>';
                    foreach ($row as $cell) {
                        echo '<td>'.htmlspecialchars((string) $cell, ENT_QUOTES, 'UTF-8').'</td>';
                    }
                    echo '</tr>';
                }
                echo '</tbody></table></body></html>';
            }, "{$table['filename']}.xls", ['Content-Type' => 'application/vnd.ms-excel; charset=UTF-8']);
        }

        return response()->streamDownload(function () use ($table) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, $table['headers']);
            foreach ($table['rows'] as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, "{$table['filename']}.csv", ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** @return array<string, mixed> */
    private function validatePaymentFilters(Request $request, bool $withPaging): array
    {
        $rules = [
            'status' => ['nullable', Rule::in(['all', ...Payment::STATUSES])],
            'planId' => ['nullable', 'integer', 'exists:plans,id'],
            'userId' => ['nullable', 'integer', 'exists:users,id'],
            'search' => ['nullable', 'string', 'max:120'],
            'date' => ['nullable', 'date'],
            'month' => ['nullable', 'regex:/^\d{4}-\d{2}$/'],
            'year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'sortBy' => ['nullable', Rule::in(['date', 'amount', 'status'])],
            'sortDir' => ['nullable', Rule::in(['asc', 'desc'])],
        ];
        if ($withPaging) {
            $rules['page'] = ['nullable', 'integer', 'min:1'];
            $rules['perPage'] = ['nullable', 'integer', 'min:10', 'max:100'];
        }

        return $request->validate($rules);
    }
}
