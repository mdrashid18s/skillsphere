<?php

namespace App\Services\Subscriptions;

use App\Models\Payment;
use App\Models\PaymentSyncLog;
use App\Models\Plan;
use App\Models\RazorpayWebhookEvent;
use App\Models\Subscription;
use App\Support\LocalTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Single source of truth for SkillSphere revenue figures, interactive analytics graphs,
 * student-wise payment tracking, transaction timelines, and CSV/Excel exports.
 * All monetary figures are stored and aggregated strictly in integer paise.
 */
class RevenueService
{
    /** Ensures any unlinked legacy Subscription rows (e.g. test fixtures) are represented in `payments`. */
    public function syncMissingSubscriptions(): void
    {
        $unlinked = Subscription::query()->whereNull('payment_record_id')->orderBy('id')->get();
        if ($unlinked->isEmpty()) {
            return;
        }

        foreach ($unlinked->groupBy(fn (Subscription $s) => $s->payment_order_id ? 'order:'.$s->payment_order_id : 'sub:'.$s->id) as $group) {
            /** @var Subscription $first */
            $first = $group->first();
            $existing = $first->payment_order_id
                ? Payment::query()->where('razorpay_order_id', $first->payment_order_id)->first()
                : Payment::query()->where('subscription_id', $first->id)->first();

            if ($existing) {
                Subscription::query()->whereIn('id', $group->pluck('id')->all())->update(['payment_record_id' => $existing->id]);

                continue;
            }

            $listRupees = (int) $group->sum(fn (Subscription $s) => (int) ($s->list_price ?? $s->amount));
            $paidRupees = (int) $group->sum('amount');
            $refundRupees = $group->contains(fn (Subscription $s) => $s->refunded_at !== null)
                ? (int) $group->sum(fn (Subscription $s) => (int) ($s->refund_amount ?? 0))
                : null;

            $status = match (true) {
                $first->refunded_at !== null || $first->status === Subscription::REFUNDED => Payment::STATUS_REFUNDED,
                $first->paid_at !== null || ($first->starts_at !== null && in_array($first->status, [Subscription::ACTIVE, Subscription::CANCELLED], true)) => Payment::STATUS_SUCCESS,
                in_array($first->status, [Subscription::CANCELLED, Subscription::REJECTED], true) => Payment::STATUS_CANCELLED,
                default => Payment::STATUS_PENDING,
            };

            $p = Payment::query()->create([
                'user_id' => $first->user_id,
                'plan_id' => $first->plan_id,
                'subscription_id' => $first->id,
                'plan_name' => $group->pluck('plan_name')->unique()->implode(' + '),
                'provider' => $first->payment_provider === PaymentService::PROVIDER ? Payment::PROVIDER_RAZORPAY : Payment::PROVIDER_MANUAL,
                'plan_price_paise' => max(0, $listRupees) * 100,
                'discount_paise' => max(0, $listRupees - $paidRupees) * 100,
                'amount_paise' => max(0, $paidRupees) * 100,
                'refund_amount_paise' => $refundRupees !== null ? max(0, $refundRupees) * 100 : null,
                'currency' => 'INR',
                'status' => $status,
                'razorpay_order_id' => $first->payment_order_id,
                'razorpay_payment_id' => $first->payment_id,
                'razorpay_refund_id' => $first->refund_id,
                'paid_at' => $first->paid_at ?? ($status === Payment::STATUS_SUCCESS ? $first->starts_at : null),
                'refunded_at' => $first->refunded_at,
                'created_at' => $first->created_at ?? now(),
                'updated_at' => $first->updated_at ?? now(),
            ]);

            Subscription::query()->whereIn('id', $group->pluck('id')->all())->update(['payment_record_id' => $p->id]);
        }
    }

    /**
     * Full summary cards + legacy-compatible `totals`, `byMonth`, `byPlan`, and latest sync metadata.
     * ONLY `status = success` transactions are counted in collected revenue!
     *
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $this->syncMissingSubscriptions();

        $all = Payment::query()->with(['plan:id,category,class_id,entrance_exam_id', 'subscription:id,class_id,entrance_exam_id'])
            ->orderBy('id')
            ->get();

        $nowLocal = LocalTime::now();
        $todayStartUtc = LocalTime::startOfDayUtc($nowLocal->toDateString());
        $todayEndUtc = LocalTime::endOfDayUtc($nowLocal->toDateString());
        $monthStartUtc = $nowLocal->copy()->startOfMonth()->utc();
        $monthEndUtc = $nowLocal->copy()->endOfMonth()->utc();

        $success = $all->where('status', Payment::STATUS_SUCCESS)->values();
        $pending = $all->where('status', Payment::STATUS_PENDING)->values();
        $failed = $all->where('status', Payment::STATUS_FAILED)->values();
        $refunded = $all->where('status', Payment::STATUS_REFUNDED)->values();

        $txTimestamp = fn (Payment $p) => $p->paid_at ?? $p->created_at;

        $todaySuccess = $success->filter(fn (Payment $p) => $txTimestamp($p)->betweenIncluded($todayStartUtc, $todayEndUtc))->values();
        $monthSuccess = $success->filter(fn (Payment $p) => $txTimestamp($p)->betweenIncluded($monthStartUtc, $monthEndUtc))->values();

        $months = collect(range(11, 0))->map(fn ($i) => $nowLocal->copy()->startOfMonth()->subMonths($i));
        $byMonth = $months->map(function (Carbon $m) use ($success, $txTimestamp) {
            $sUtc = $m->copy()->startOfMonth()->utc();
            $eUtc = $m->copy()->endOfMonth()->utc();
            $in = $success->filter(fn (Payment $p) => $txTimestamp($p)->betweenIncluded($sUtc, $eUtc));
            $paise = (int) $in->sum('amount_paise');

            return [
                'month' => $m->format('Y-m'),
                'label' => $m->format('M y'),
                'amount' => intdiv($paise, 100),
                'amountPaise' => $paise,
                'count' => $in->count(),
            ];
        })->values();

        $byPlan = $success->groupBy('plan_name')->map(function ($g, $name) {
            $first = $g->first();
            $isClass = $first->plan?->class_id !== null || $first->subscription?->class_id !== null;
            $paise = (int) $g->sum('amount_paise');

            return [
                'plan' => $name,
                'category' => $isClass ? Plan::CLASS_WISE : Plan::ENTRANCE,
                'count' => $g->count(),
                'amount' => intdiv($paise, 100),
                'amountPaise' => $paise,
            ];
        })->sortByDesc('amountPaise')->values();

        $totalPaise = (int) $success->sum('amount_paise');
        $todayPaise = (int) $todaySuccess->sum('amount_paise');
        $monthPaise = (int) $monthSuccess->sum('amount_paise');
        $pendingPaise = (int) $pending->sum('amount_paise');
        $failedPaise = (int) $failed->sum('amount_paise');
        $refundedPaise = (int) $refunded->sum(fn (Payment $p) => (int) ($p->refund_amount_paise ?? $p->amount_paise));
        $last30Paise = (int) $success->filter(fn (Payment $p) => $txTimestamp($p)->gte(now()->subDays(30)))->sum('amount_paise');
        $onlinePaise = (int) $success->where('provider', Payment::PROVIDER_RAZORPAY)->sum('amount_paise');
        $manualPaise = (int) $success->where('provider', Payment::PROVIDER_MANUAL)->sum('amount_paise');

        $classPaise = (int) $success->filter(fn (Payment $p) => $p->plan?->class_id !== null || $p->subscription?->class_id !== null)->sum('amount_paise');
        $entrancePaise = max(0, $totalPaise - $classPaise);

        $lastSync = PaymentSyncLog::query()->latest('id')->first();

        return [
            'cards' => [
                'todayRevenue' => ['paise' => $todayPaise, 'rupees' => round($todayPaise / 100, 2), 'count' => $todaySuccess->count()],
                'thisMonthRevenue' => ['paise' => $monthPaise, 'rupees' => round($monthPaise / 100, 2), 'count' => $monthSuccess->count()],
                'totalRevenue' => ['paise' => $totalPaise, 'rupees' => round($totalPaise / 100, 2), 'count' => $success->count()],
                'pendingPayments' => ['paise' => $pendingPaise, 'rupees' => round($pendingPaise / 100, 2), 'count' => $pending->count()],
                'failedPayments' => ['paise' => $failedPaise, 'rupees' => round($failedPaise / 100, 2), 'count' => $failed->count()],
                'totalSales' => ['count' => $success->count(), 'refundedCount' => $refunded->count(), 'refundedPaise' => $refundedPaise],
            ],
            // Backward-compatible keys used by legacy consumers & existing tests
            'totals' => [
                'allTime' => intdiv($totalPaise, 100),
                'thisMonth' => intdiv($monthPaise, 100),
                'last30Days' => intdiv($last30Paise, 100),
                'packagesSold' => $success->count(),
                'online' => intdiv($onlinePaise, 100),
                'manual' => intdiv($manualPaise, 100),
                'refunded' => intdiv($refundedPaise, 100),
                'refundCount' => $refunded->count(),
                'pendingCount' => $pending->count(),
                'pendingAmount' => intdiv($pendingPaise, 100),
                'byTrack' => [
                    'class' => intdiv($classPaise, 100),
                    'entrance' => intdiv($entrancePaise, 100),
                ],
            ],
            'byMonth' => $byMonth->all(),
            'byPlan' => $byPlan->all(),
            'plans' => Plan::query()->where('is_active', true)->orderBy('name')->get(['id', 'name', 'price'])
                ->map(fn (Plan $p) => ['id' => (string) $p->id, 'name' => $p->name, 'pricePaise' => (int) $p->price * 100])->values()->all(),
            'lastSync' => $lastSync ? [
                'trigger' => $lastSync->trigger,
                'checked' => $lastSync->checked_count,
                'updated' => $lastSync->updated_count,
                'stillPending' => $lastSync->still_pending_count,
                'failed' => $lastSync->failed_count,
                'syncedAt' => ($lastSync->finished_at ?? $lastSync->started_at)?->toIso8601String(),
            ] : null,
        ];
    }

    /**
     * Interactive chart aggregation shared between main Admin Dashboard and dedicated Revenue page.
     * Supports presets (`today`, `7d`, `this_month`, `last_month`, `this_year`, `custom`),
     * `granularity` (`daily`, `monthly`, `yearly`), explicit `month` (`YYYY-MM`), explicit `year`,
     * and `compareMonth` (`YYYY-MM`).
     *
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    public function analytics(array $params = []): array
    {
        $this->syncMissingSubscriptions();

        $nowLocal = LocalTime::now();
        $preset = (string) ($params['preset'] ?? 'this_month');
        $granularity = (string) ($params['granularity'] ?? 'daily');
        $monthParam = ! empty($params['month']) ? (string) $params['month'] : null;
        $yearParam = ! empty($params['year']) ? (int) $params['year'] : null;
        $compareMonth = ! empty($params['compareMonth']) ? (string) $params['compareMonth'] : null;

        if ($monthParam && preg_match('/^\d{4}-\d{2}$/', $monthParam)) {
            $startLocal = Carbon::createFromFormat('Y-m', $monthParam, LocalTime::zone())->startOfMonth();
            $endLocal = $startLocal->copy()->endOfMonth();
            if ($granularity === 'yearly') {
                $granularity = 'daily';
            }
            $preset = 'month';
        } elseif ($preset === 'today') {
            $startLocal = $nowLocal->copy()->startOfDay();
            $endLocal = $nowLocal->copy()->endOfDay();
            $granularity = 'daily';
        } elseif ($preset === '7d') {
            $startLocal = $nowLocal->copy()->subDays(6)->startOfDay();
            $endLocal = $nowLocal->copy()->endOfDay();
            $granularity = 'daily';
        } elseif ($preset === 'last_month') {
            $startLocal = $nowLocal->copy()->subMonthNoOverflow()->startOfMonth();
            $endLocal = $startLocal->copy()->endOfMonth();
            $granularity = 'daily';
        } elseif ($preset === 'this_year' || ($yearParam && $granularity !== 'yearly' && empty($params['from']))) {
            $y = $yearParam ?: $nowLocal->year;
            $startLocal = Carbon::create($y, 1, 1, 0, 0, 0, LocalTime::zone())->startOfYear();
            $endLocal = $startLocal->copy()->endOfYear();
            if ($granularity === 'daily' && ! $monthParam) {
                $granularity = 'monthly';
            }
        } elseif ($granularity === 'yearly') {
            $startLocal = $nowLocal->copy()->subYears(4)->startOfYear();
            $endLocal = $nowLocal->copy()->endOfYear();
        } elseif ($preset === 'custom' && ! empty($params['from']) && ! empty($params['to'])) {
            $startLocal = Carbon::parse((string) $params['from'], LocalTime::zone())->startOfDay();
            $endLocal = Carbon::parse((string) $params['to'], LocalTime::zone())->endOfDay();
            if ($startLocal->gt($endLocal)) {
                [$startLocal, $endLocal] = [$endLocal->copy()->startOfDay(), $startLocal->copy()->endOfDay()];
            }
        } else {
            // Default: This Month (daily points across the current month)
            $startLocal = $nowLocal->copy()->startOfMonth();
            $endLocal = $nowLocal->copy()->endOfMonth();
            $preset = 'this_month';
        }

        $startUtc = $startLocal->copy()->utc();
        $endUtc = $endLocal->copy()->utc();

        $rows = Payment::query()
            ->successful()
            ->where(fn ($q) => $q->whereBetween('paid_at', [$startUtc, $endUtc])
                ->orWhere(fn ($w) => $w->whereNull('paid_at')->whereBetween('created_at', [$startUtc, $endUtc])))
            ->get(['id', 'amount_paise', 'paid_at', 'created_at']);

        // Compare month data (aligns Day 1..31 cleanly against the primary range)
        $compareByDay = [];
        $compareTotals = null;
        if ($compareMonth && preg_match('/^\d{4}-\d{2}$/', $compareMonth)) {
            $cStart = Carbon::createFromFormat('Y-m', $compareMonth, LocalTime::zone())->startOfMonth();
            $cEnd = $cStart->copy()->endOfMonth();
            $cRows = Payment::query()
                ->successful()
                ->where(fn ($q) => $q->whereBetween('paid_at', [$cStart->copy()->utc(), $cEnd->copy()->utc()])
                    ->orWhere(fn ($w) => $w->whereNull('paid_at')->whereBetween('created_at', [$cStart->copy()->utc(), $cEnd->copy()->utc()])))
                ->get(['id', 'amount_paise', 'paid_at', 'created_at']);

            foreach ($cRows as $cr) {
                $d = (int) LocalTime::of($cr->paid_at ?? $cr->created_at)->day;
                $compareByDay[$d] = [
                    'paise' => ($compareByDay[$d]['paise'] ?? 0) + (int) $cr->amount_paise,
                    'count' => ($compareByDay[$d]['count'] ?? 0) + 1,
                ];
            }
            $cPaise = (int) $cRows->sum('amount_paise');
            $compareTotals = [
                'month' => $compareMonth,
                'label' => $cStart->format('M Y'),
                'revenuePaise' => $cPaise,
                'revenueRupees' => round($cPaise / 100, 2),
                'transactions' => $cRows->count(),
            ];
        }

        $series = [];
        if ($granularity === 'yearly') {
            $grouped = [];
            foreach ($rows as $r) {
                $y = (string) LocalTime::of($r->paid_at ?? $r->created_at)->year;
                $grouped[$y] = [
                    'paise' => ($grouped[$y]['paise'] ?? 0) + (int) $r->amount_paise,
                    'count' => ($grouped[$y]['count'] ?? 0) + 1,
                ];
            }
            $cursor = $startLocal->copy()->startOfYear();
            while ($cursor->lte($endLocal)) {
                $yKey = (string) $cursor->year;
                $p = $grouped[$yKey]['paise'] ?? 0;
                $c = $grouped[$yKey]['count'] ?? 0;
                $series[] = [
                    'key' => $yKey,
                    'label' => $yKey,
                    'revenuePaise' => $p,
                    'revenueRupees' => round($p / 100, 2),
                    'transactions' => $c,
                ];
                $cursor->addYear();
            }
        } elseif ($granularity === 'monthly') {
            $grouped = [];
            foreach ($rows as $r) {
                $mKey = LocalTime::of($r->paid_at ?? $r->created_at)->format('Y-m');
                $grouped[$mKey] = [
                    'paise' => ($grouped[$mKey]['paise'] ?? 0) + (int) $r->amount_paise,
                    'count' => ($grouped[$mKey]['count'] ?? 0) + 1,
                ];
            }
            $cursor = $startLocal->copy()->startOfMonth();
            while ($cursor->lte($endLocal)) {
                $mKey = $cursor->format('Y-m');
                $p = $grouped[$mKey]['paise'] ?? 0;
                $c = $grouped[$mKey]['count'] ?? 0;
                $series[] = [
                    'key' => $mKey,
                    'label' => $cursor->format('M y'),
                    'revenuePaise' => $p,
                    'revenueRupees' => round($p / 100, 2),
                    'transactions' => $c,
                ];
                $cursor->addMonthNoOverflow();
            }
        } else {
            // Daily points
            $grouped = [];
            foreach ($rows as $r) {
                $dKey = LocalTime::of($r->paid_at ?? $r->created_at)->toDateString();
                $grouped[$dKey] = [
                    'paise' => ($grouped[$dKey]['paise'] ?? 0) + (int) $r->amount_paise,
                    'count' => ($grouped[$dKey]['count'] ?? 0) + 1,
                ];
            }
            $cursor = $startLocal->copy()->startOfDay();
            $daysCount = 0;
            while ($cursor->lte($endLocal) && $daysCount < 370) {
                $dKey = $cursor->toDateString();
                $p = $grouped[$dKey]['paise'] ?? 0;
                $c = $grouped[$dKey]['count'] ?? 0;
                $point = [
                    'key' => $dKey,
                    'label' => $cursor->format('d M'),
                    'revenuePaise' => $p,
                    'revenueRupees' => round($p / 100, 2),
                    'transactions' => $c,
                ];
                if ($compareTotals !== null) {
                    $cp = $compareByDay[(int) $cursor->day]['paise'] ?? 0;
                    $cc = $compareByDay[(int) $cursor->day]['count'] ?? 0;
                    $point['compareRevenuePaise'] = $cp;
                    $point['compareRevenueRupees'] = round($cp / 100, 2);
                    $point['compareTransactions'] = $cc;
                }
                $series[] = $point;
                $cursor->addDay();
                $daysCount++;
            }
        }

        $totalPaise = (int) $rows->sum('amount_paise');
        $txCount = $rows->count();

        $availableYears = Payment::query()
            ->successful()
            ->pluck('paid_at')
            ->filter()
            ->map(fn ($dt) => LocalTime::of($dt)->year)
            ->push($nowLocal->year)
            ->push($nowLocal->year - 1)
            ->unique()
            ->sortDesc()
            ->values()
            ->all();

        return [
            'preset' => $preset,
            'granularity' => $granularity,
            'from' => $startLocal->toDateString(),
            'to' => $endLocal->toDateString(),
            'month' => $monthParam,
            'year' => $yearParam ?? $startLocal->year,
            'compareMonth' => $compareMonth,
            'periodTotals' => [
                'revenuePaise' => $totalPaise,
                'revenueRupees' => round($totalPaise / 100, 2),
                'transactions' => $txCount,
                'avgOrderPaise' => $txCount > 0 ? intdiv($totalPaise, $txCount) : 0,
            ],
            'compareTotals' => $compareTotals,
            'series' => $series,
            'availableYears' => $availableYears,
        ];
    }

    /**
     * Filterable, sortable, paginated Student-Wise Payment Ledger.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function payments(array $filters = []): array
    {
        $this->syncMissingSubscriptions();

        $query = $this->filteredPaymentsQuery($filters)
            ->with(['user:id,name,email,mobile', 'plan:id,name,price', 'subscription', 'subscriptions']);

        $sortBy = (string) ($filters['sortBy'] ?? 'date');
        $sortDir = strtolower((string) ($filters['sortDir'] ?? 'desc')) === 'asc' ? 'asc' : 'desc';

        if ($sortBy === 'amount') {
            $query->orderBy('amount_paise', $sortDir)->orderBy('id', 'desc');
        } elseif ($sortBy === 'status') {
            $query->orderBy('status', $sortDir)->orderBy('id', 'desc');
        } else {
            $query->orderByRaw('COALESCE(paid_at, created_at) '.($sortDir === 'asc' ? 'ASC' : 'DESC'))->orderBy('id', $sortDir);
        }

        $perPage = min(100, max(10, (int) ($filters['perPage'] ?? 20)));
        $paginator = $query->paginate($perPage);

        $rows = collect($paginator->items())->map(fn (Payment $p) => $this->presentPaymentRow($p))->values()->all();

        $studentSummary = null;
        if (! empty($filters['userId'])) {
            $uid = (int) $filters['userId'];
            $studentPayments = Payment::query()->where('user_id', $uid)->get();
            $totalSpentPaise = (int) $studentPayments->where('status', Payment::STATUS_SUCCESS)->sum('amount_paise');
            $studentSummary = [
                'studentId' => (string) $uid,
                'totalTransactions' => $studentPayments->count(),
                'successfulTransactions' => $studentPayments->where('status', Payment::STATUS_SUCCESS)->count(),
                'pendingTransactions' => $studentPayments->where('status', Payment::STATUS_PENDING)->count(),
                'failedTransactions' => $studentPayments->where('status', Payment::STATUS_FAILED)->count(),
                'totalSpentPaise' => $totalSpentPaise,
            ];
        }

        return [
            'data' => $rows,
            'meta' => [
                'page' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'studentSummary' => $studentSummary,
        ];
    }

    /** Full payment details + subscription + event timeline + Razorpay webhook log for one transaction. */
    public function paymentDetail(Payment $payment): array
    {
        $payment->load([
            'user:id,name,email,mobile',
            'plan',
            'subscription',
            'subscriptions',
            'events.actor:id,name',
        ]);

        $webhooks = ($payment->razorpay_order_id || $payment->razorpay_payment_id)
            ? RazorpayWebhookEvent::query()
                ->where(function ($q) use ($payment) {
                    if ($payment->razorpay_order_id) {
                        $q->where('razorpay_order_id', $payment->razorpay_order_id);
                    }
                    if ($payment->razorpay_payment_id) {
                        $q->orWhere('razorpay_payment_id', $payment->razorpay_payment_id);
                    }
                })
                ->orderBy('id')
                ->get()
            : collect();

        $subs = $payment->subscriptions->isNotEmpty()
            ? $payment->subscriptions
            : ($payment->subscription ? collect([$payment->subscription]) : collect());

        return [
            'payment' => $this->presentPaymentRow($payment),
            'subscriptions' => $subs->map(fn (Subscription $s) => $s->toApi())->values()->all(),
            'events' => $payment->events->map(fn ($e) => [
                'id' => (string) $e->id,
                'eventType' => $e->event_type,
                'fromStatus' => $e->from_status,
                'toStatus' => $e->to_status,
                'source' => $e->source,
                'message' => $e->message,
                'actor' => $e->actor?->name,
                'payload' => $e->payload,
                'createdAt' => $e->created_at?->toIso8601String(),
            ])->values()->all(),
            'webhooks' => $webhooks->map(fn (RazorpayWebhookEvent $w) => [
                'id' => (string) $w->id,
                'eventId' => $w->event_id,
                'eventType' => $w->event_type,
                'signatureValid' => (bool) $w->signature_valid,
                'status' => $w->status,
                'errorMessage' => $w->error_message,
                'razorpayOrderId' => $w->razorpay_order_id,
                'razorpayPaymentId' => $w->razorpay_payment_id,
                'processedAt' => ($w->processed_at ?? $w->created_at)?->toIso8601String(),
            ])->values()->all(),
        ];
    }

    /**
     * Build headers & tabular rows for CSV or Excel report exports, applying current filters cleanly.
     *
     * @param  array<string, mixed>  $filters
     * @return array{filename: string, headers: list<string>, rows: list<list<mixed>>}
     */
    public function exportData(string $report, array $filters = []): array
    {
        $this->syncMissingSubscriptions();
        $dateStamp = LocalTime::now()->format('Y-m-d');

        if ($report === 'pending') {
            $filters['status'] = Payment::STATUS_PENDING;
        } elseif ($report === 'failed') {
            $filters['status'] = Payment::STATUS_FAILED;
        }

        $query = $this->filteredPaymentsQuery($filters)
            ->with(['user:id,name,email,mobile', 'plan:id,name,price', 'subscription', 'subscriptions'])
            ->orderByDesc('id');

        if ($report === 'monthly') {
            $items = (clone $query)->where('status', Payment::STATUS_SUCCESS)->get();
            $rows = $items->groupBy(fn (Payment $p) => LocalTime::of($p->paid_at ?? $p->created_at)->format('Y-m'))
                ->sortKeysDesc()
                ->map(function ($g, $ym) {
                    $paise = (int) $g->sum('amount_paise');

                    return [$ym, $g->count(), number_format($paise / 100, 2, '.', ''), $paise];
                })->values()->all();

            return ['filename' => "revenue-monthly-{$dateStamp}", 'headers' => ['Month (YYYY-MM)', 'Successful Transactions', 'Revenue (INR)', 'Revenue (Paise)'], 'rows' => $rows];
        }

        if ($report === 'daily') {
            $items = (clone $query)->where('status', Payment::STATUS_SUCCESS)->get();
            $rows = $items->groupBy(fn (Payment $p) => LocalTime::of($p->paid_at ?? $p->created_at)->toDateString())
                ->sortKeysDesc()
                ->map(function ($g, $d) {
                    $paise = (int) $g->sum('amount_paise');

                    return [$d, $g->count(), number_format($paise / 100, 2, '.', ''), $paise];
                })->values()->all();

            return ['filename' => "revenue-daily-{$dateStamp}", 'headers' => ['Date', 'Successful Transactions', 'Revenue (INR)', 'Revenue (Paise)'], 'rows' => $rows];
        }

        if ($report === 'plan') {
            $items = (clone $query)->where('status', Payment::STATUS_SUCCESS)->get();
            $rows = $items->groupBy('plan_name')
                ->map(function ($g, $plan) {
                    $paise = (int) $g->sum('amount_paise');

                    return [$plan, $g->count(), number_format($paise / 100, 2, '.', ''), $paise];
                })->sortByDesc(fn ($r) => (int) $r[3])->values()->all();

            return ['filename' => "revenue-by-plan-{$dateStamp}", 'headers' => ['Plan Name', 'Sales Count', 'Revenue (INR)', 'Revenue (Paise)'], 'rows' => $rows];
        }

        if ($report === 'student') {
            $items = $query->get();
            $rows = $items->groupBy('user_id')->map(function ($g) {
                $u = $g->first()->user;
                $paidPaise = (int) $g->where('status', Payment::STATUS_SUCCESS)->sum('amount_paise');

                return [
                    (string) ($u?->id ?? ''),
                    $u?->name ?? 'Student',
                    $u?->email ?? '',
                    $u?->mobile ?? '',
                    $g->count(),
                    $g->where('status', Payment::STATUS_SUCCESS)->count(),
                    $g->where('status', Payment::STATUS_PENDING)->count(),
                    $g->where('status', Payment::STATUS_FAILED)->count(),
                    number_format($paidPaise / 100, 2, '.', ''),
                    $paidPaise,
                ];
            })->sortByDesc(fn ($r) => (int) $r[9])->values()->all();

            return [
                'filename' => "revenue-by-student-{$dateStamp}",
                'headers' => ['Student ID', 'Student Name', 'Email', 'Phone', 'Total Attempts', 'Success', 'Pending', 'Failed', 'Total Paid (INR)', 'Total Paid (Paise)'],
                'rows' => $rows,
            ];
        }

        // Default / transactions / pending / failed detailed ledger
        $items = $query->get()->map(function (Payment $p) {
            $r = $this->presentPaymentRow($p);

            return [
                $r['id'],
                $r['student']['id'],
                $r['student']['name'],
                $r['student']['email'],
                $r['student']['phone'] ?? '',
                $r['purchasedPlan'],
                number_format($r['planPricePaise'] / 100, 2, '.', ''),
                number_format($r['paymentAmountPaise'] / 100, 2, '.', ''),
                $r['paymentAmountPaise'],
                $r['paymentStatus'],
                $r['provider'],
                $r['razorpayPaymentId'] ?? '',
                $r['razorpayOrderId'] ?? '',
                $r['paymentDate'] ?? '',
                $r['subscriptionStatus'] ?? '',
                $r['subscriptionStartDate'] ?? '',
                $r['subscriptionExpiryDate'] ?? '',
            ];
        })->all();

        $prefix = in_array($report, ['pending', 'failed'], true) ? "{$report}-payments" : 'payments-report';

        return [
            'filename' => "{$prefix}-{$dateStamp}",
            'headers' => [
                'Payment Record ID', 'Student ID', 'Student Name', 'Email', 'Phone', 'Purchased Plan',
                'Plan Price (INR)', 'Paid Amount (INR)', 'Paid Amount (Paise)', 'Payment Status',
                'Provider', 'Razorpay Payment ID', 'Razorpay Order ID', 'Payment Date',
                'Subscription Status', 'Subscription Start', 'Subscription Expiry',
            ],
            'rows' => $items,
        ];
    }

    /** @param array<string, mixed> $f */
    private function filteredPaymentsQuery(array $f): Builder
    {
        $status = ! empty($f['status']) && $f['status'] !== 'all' ? (string) $f['status'] : null;
        $planId = ! empty($f['planId']) ? (int) $f['planId'] : null;
        $userId = ! empty($f['userId']) ? (int) $f['userId'] : null;
        $search = ! empty($f['search']) ? trim((string) $f['search']) : null;
        $date = ! empty($f['date']) ? (string) $f['date'] : null;
        $month = ! empty($f['month']) ? (string) $f['month'] : null;
        $year = ! empty($f['year']) ? (int) $f['year'] : null;
        $from = ! empty($f['from']) ? (string) $f['from'] : null;
        $to = ! empty($f['to']) ? (string) $f['to'] : null;

        $q = Payment::query()
            ->when($status, fn (Builder $b) => $b->where('status', $status))
            ->when($userId, fn (Builder $b) => $b->where('user_id', $userId))
            ->when($planId, function (Builder $b) use ($planId) {
                $b->where(fn (Builder $w) => $w->where('plan_id', $planId)
                    ->orWhereHas('subscriptions', fn (Builder $sq) => $sq->where('plan_id', $planId)));
            })
            ->when($search, function (Builder $b) use ($search) {
                $escaped = $b->getConnection()->getDriverName() === 'sqlite' ? $search : addcslashes($search, '%_\\');
                $like = '%'.$escaped.'%';
                $b->where(function (Builder $w) use ($search, $like) {
                    $w->where('razorpay_payment_id', 'like', $like)
                        ->orWhere('razorpay_order_id', 'like', $like)
                        ->orWhere('plan_name', 'like', $like)
                        ->orWhereHas('user', function (Builder $uq) use ($search, $like) {
                            $uq->where('name', 'like', $like)
                                ->orWhere('email', 'like', $like)
                                ->orWhere('mobile', 'like', $like);
                            if (ctype_digit($search)) {
                                $uq->orWhereKey((int) $search);
                            }
                        });
                });
            });

        $dateCol = DB::raw('COALESCE(paid_at, created_at)');
        if ($date) {
            $q->whereBetween($dateCol, [LocalTime::startOfDayUtc($date), LocalTime::endOfDayUtc($date)]);
        } elseif ($month && preg_match('/^\d{4}-\d{2}$/', $month)) {
            $m = Carbon::createFromFormat('Y-m', $month, LocalTime::zone());
            $q->whereBetween($dateCol, [$m->copy()->startOfMonth()->utc(), $m->copy()->endOfMonth()->utc()]);
        } elseif ($year) {
            $y = Carbon::create($year, 1, 1, 0, 0, 0, LocalTime::zone());
            $q->whereBetween($dateCol, [$y->copy()->startOfYear()->utc(), $y->copy()->endOfYear()->utc()]);
        } elseif ($from || $to) {
            if ($from) {
                $q->where($dateCol, '>=', LocalTime::startOfDayUtc($from));
            }
            if ($to) {
                $q->where($dateCol, '<=', LocalTime::endOfDayUtc($to));
            }
        }

        return $q;
    }

    /** @return array<string, mixed> */
    private function presentPaymentRow(Payment $p): array
    {
        $subs = $p->subscriptions->isNotEmpty()
            ? $p->subscriptions
            : ($p->subscription ? collect([$p->subscription]) : collect());
        /** @var Subscription|null $primarySub */
        $primarySub = $subs->first();

        $subStatus = null;
        if ($primarySub) {
            $subStatus = $primarySub->status;
            if ($subStatus === Subscription::ACTIVE && $primarySub->ends_at?->isPast()) {
                $subStatus = 'expired';
            }
        }

        $displayDate = $p->paid_at ?? $p->created_at;

        return [
            'id' => (string) $p->id,
            'student' => [
                'id' => (string) $p->user_id,
                'name' => $p->user?->name ?? 'Deleted student',
                'email' => $p->user?->email ?? '',
                'phone' => $p->user?->mobile,
            ],
            'planId' => $p->plan_id ? (string) $p->plan_id : null,
            'purchasedPlan' => $p->plan_name,
            'planPricePaise' => (int) $p->plan_price_paise,
            'discountPaise' => (int) $p->discount_paise,
            'paymentAmountPaise' => (int) $p->amount_paise,
            'refundAmountPaise' => $p->refund_amount_paise !== null ? (int) $p->refund_amount_paise : null,
            'currency' => $p->currency,
            'provider' => $p->provider,
            'paymentMethod' => $p->payment_method,
            'paymentStatus' => $p->status,
            'razorpayPaymentId' => $p->razorpay_payment_id,
            'razorpayOrderId' => $p->razorpay_order_id,
            'razorpayRefundId' => $p->razorpay_refund_id,
            'failureReason' => $p->failure_reason,
            'paymentDate' => $displayDate?->toIso8601String(),
            'paidAt' => $p->paid_at?->toIso8601String(),
            'refundedAt' => $p->refunded_at?->toIso8601String(),
            'lastSyncedAt' => $p->last_synced_at?->toIso8601String(),
            'createdAt' => $p->created_at?->toIso8601String(),
            'subscriptionStatus' => $subStatus,
            'subscriptionStartDate' => $primarySub?->starts_at?->toIso8601String(),
            'subscriptionExpiryDate' => $primarySub?->ends_at?->toIso8601String(),
            'subscriptionsCount' => $subs->count(),
        ];
    }
}
