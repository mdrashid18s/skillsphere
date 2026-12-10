"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  ChevronRight,
  IndianRupee,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import {
  formatPaise,
  revenueService,
  type ExportReportType,
  type PaymentRow,
  type PaymentStatus,
  type RazorpaySyncResult,
} from "@/services/revenue.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar } from "@/components/common/Pagination";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { BarList } from "@/components/charts/BarList";
import { StatStrip, StatStripItem } from "@/components/dashboard/StatStrip";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate, formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; tone: "success" | "warning" | "danger" | "neutral" | "accent" }> = {
  success: { label: "Success", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export default function RevenuePage() {
  const toast = useToast();
  const router = useRouter();
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Sync state
  const [syncing, setSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<RazorpaySyncResult | null>(null);

  // Payment table filters
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [planId, setPlanId] = useState("");
  const [month, setMonth] = useState("");
  // Phones only: plan, month and sort fold behind a "Filters" button; the badge counts plan/month in use.
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = (planId ? 1 : 0) + (month ? 1 : 0);
  const [userId, setUserId] = useState("");
  const [sortBy, setSortBy] = useState<"date" | "amount" | "status">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  // Export state
  const [exportReport, setExportReport] = useState<ExportReportType>("transactions");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debounced, status, planId, month, userId, sortBy, sortDir]);

  const summary = useAsync(() => revenueService.summary(), [refreshSignal]);
  const payments = useAsync(
    () =>
      revenueService.payments({
        status,
        planId: planId || undefined,
        userId: userId || undefined,
        search: debounced || undefined,
        month: month || undefined,
        sortBy,
        sortDir,
        page,
        perPage: 15,
      }),
    [status, planId, userId, debounced, month, sortBy, sortDir, page, refreshSignal],
  );

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await revenueService.syncRazorpay();
      setLastSyncResult(res);
      setRefreshSignal((s) => s + 1);
      if (!res.enabled) {
        toast.info("Razorpay API credentials are not configured in this environment.");
      } else {
        toast.success(`Synced with Razorpay: ${res.updated} updated, ${res.stillPending} still pending, ${res.failedToSync} failed.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not synchronize with Razorpay.");
    } finally {
      setSyncing(false);
    }
  };

  const handleExport = async (format: "csv" | "excel") => {
    if (exporting) return;
    setExporting(true);
    try {
      await revenueService.exportReport(exportReport, format, {
        status,
        planId: planId || undefined,
        userId: userId || undefined,
        search: debounced || undefined,
        month: month || undefined,
      });
      toast.success(`${exportReport} report exported (${format.toUpperCase()}).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const clearTableFilters = () => {
    setSearch("");
    setDebounced("");
    setStatus("all");
    setPlanId("");
    setMonth("");
    setUserId("");
  };

  const hasFilters = Boolean(search || status !== "all" || planId || month || userId);
  const s = summary.data;
  const topPlans = s?.byPlan.slice(0, 8) ?? [];
  const maxPlan = Math.max(1, ...topPlans.map((p) => p.amount));

  return (
    <RequirePermission perm="revenue">
      <PageHeader
        title="Revenue"
        description="Real-time verified Razorpay collections, interactive revenue analytics and student payment ledger."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="accent"
              loading={syncing}
              disabled={syncing}
              onClick={() => void handleSync()}
              leftIcon={<RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {lastSyncResult && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-royal-200 bg-royal-50/70 px-4 py-3 text-xs text-navy-800">
          <div className="flex flex-wrap items-center gap-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-royal-700" />
            <span>
              <b>Razorpay Sync Completed:</b> Checked <b>{lastSyncResult.checked}</b> pending ·{" "}
              <b className="text-success-700">{lastSyncResult.updated} updated</b> ·{" "}
              <b className="text-amber-700">{lastSyncResult.stillPending} still pending</b> ·{" "}
              <b className="text-danger-700">{lastSyncResult.failedToSync} failed</b>
            </span>
          </div>
          <button type="button" onClick={() => setLastSyncResult(null)} className="text-navy-400 hover:text-navy-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 6 SaaS Revenue Summary Cards */}
      {summary.loading && !s ? (
        <CardSkeleton lines={2} className="mb-6" />
      ) : summary.error || !s ? (
        <ErrorState message={summary.error?.message ?? "Couldn't load revenue summary."} onRetry={summary.reload} />
      ) : (
        <StatStrip className="mb-6 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatStripItem
            tone="success"
            icon={<IndianRupee />}
            label="Today's Revenue"
            value={formatPaise(s.cards.todayRevenue.paise)}
            sub={`${s.cards.todayRevenue.count} successful payments`}
          />
          <StatStripItem
            tone="indigo"
            icon={<TrendingUp />}
            label="This Month's Revenue"
            value={formatPaise(s.cards.thisMonthRevenue.paise)}
            sub={`${s.cards.thisMonthRevenue.count} monthly payments`}
          />
          <StatStripItem
            tone="gold"
            icon={<Crown />}
            label="Total Revenue"
            value={formatPaise(s.cards.totalRevenue.paise)}
            valueClassName="text-royal-700"
            sub="Verified collections all-time"
          />
          <StatStripItem
            tone="warning"
            icon={<Clock />}
            label="Pending Payments"
            value={formatPaise(s.cards.pendingPayments.paise)}
            sub={`${s.cards.pendingPayments.count} awaiting verification`}
          />
          <StatStripItem
            tone="danger"
            icon={<XCircle />}
            label="Failed Payments"
            value={formatPaise(s.cards.failedPayments.paise)}
            sub={`${s.cards.failedPayments.count} failed transactions`}
          />
          <StatStripItem
            tone="slate"
            icon={<ShoppingBag />}
            label="Total Sales"
            value={String(s.cards.totalSales.count)}
            sub={s.lastSync?.syncedAt ? `Synced ${formatRelative(s.lastSync.syncedAt)}` : "Verified subscriptions"}
          />
        </StatStrip>
      )}

      {/* Student-Wise Revenue & Payment Table */}
      <Card className="mb-6 overflow-hidden">
        <CardHeader
          className="pb-4 sm:pb-5"
          title="Student-Wise Payments & Transactions"
          subtitle="Click any payment row to inspect full transaction details, Razorpay sync & webhook timeline."
          action={
            // Phones: the report picker on its own line, CSV and Excel side by side below it.
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={exportReport}
                onChange={(e) => setExportReport(e.target.value as ExportReportType)}
                className="h-9 w-full rounded-xl border border-navy-200 bg-white px-2.5 text-xs font-semibold text-navy-700 sm:w-auto"
                aria-label="Report type"
              >
                <option value="transactions">Filtered Transactions</option>
                <option value="monthly">Monthly Revenue</option>
                <option value="daily">Daily Revenue</option>
                <option value="student">Student-Wise Summary</option>
                <option value="plan">Plan-Wise Revenue</option>
                <option value="pending">Pending Payments</option>
                <option value="failed">Failed Payments</option>
              </select>
              <Button size="sm" variant="outline" className="flex-1 sm:flex-none" disabled={exporting} onClick={() => void handleExport("csv")} leftIcon={<Download className="h-3.5 w-3.5" />}>
                CSV
              </Button>
              <Button size="sm" variant="outline" className="flex-1 sm:flex-none" disabled={exporting} onClick={() => void handleExport("excel")} leftIcon={<Download className="h-3.5 w-3.5" />}>
                Excel
              </Button>
            </div>
          }
        />

        {/* Phones: two lines — search, then status + a "Filters" button that opens plan / month / sort.
            Tablets: search, then the four filters in one row. Desktop: everything in one row. */}
        <div className="space-y-2.5 border-y border-navy-100 bg-surface/70 px-3 py-3 sm:px-6 sm:py-3.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5 lg:grid-cols-12">
            <div className="relative col-span-2 min-w-0 sm:col-span-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, phone, payment ID…"
                aria-label="Search by student, ID, email, phone or payment/order ID"
                className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-10 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
              />
            </div>

            <select value={status} onChange={(e) => setStatus(e.target.value)} className={cn(selectSm, "w-full min-w-0 lg:col-span-2")} aria-label="Payment status">
              <option value="all">All statuses</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-controls="revenue-filters"
              className={cn(
                "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition sm:hidden",
                showFilters || activeFilters ? "border-royal-300 bg-royal-50 text-royal-700" : "border-navy-200 bg-white text-navy-700",
              )}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
              {activeFilters > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-royal-600 px-1 text-[11px] text-white">{activeFilters}</span>}
            </button>

            <div id="revenue-filters" className={cn(showFilters ? "col-span-2 grid grid-cols-2 gap-2" : "hidden", "sm:contents")}>

            <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={cn(selectSm, "w-full min-w-0 lg:col-span-2")} aria-label="Filter by plan">
              <option value="">All plans</option>
              {(s?.plans ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Filter by month"
              className={cn(selectSm, "w-full min-w-0 lg:col-span-2")}
            />

            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [col, dir] = e.target.value.split(":") as ["date" | "amount" | "status", "asc" | "desc"];
                setSortBy(col);
                setSortDir(dir);
              }}
              className={cn(selectSm, "col-span-2 w-full min-w-0 sm:col-span-1 lg:col-span-2")}
              aria-label="Sort payments"
            >
              <option value="date:desc">Newest first</option>
              <option value="date:asc">Oldest first</option>
              <option value="amount:desc">Highest amount</option>
              <option value="amount:asc">Lowest amount</option>
              <option value="status:asc">Status (A-Z)</option>
            </select>
            </div>
          </div>

          {hasFilters && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearTableFilters}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-navy-200 bg-white px-2.5 text-xs font-semibold text-navy-700 hover:bg-surface"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset filters
              </button>
            </div>
          )}

          {payments.data?.studentSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-royal-200 bg-royal-50/70 px-3.5 py-2 text-xs text-navy-800">
              <span>
                Filtered to Student ID <b>#{payments.data.studentSummary.studentId}</b> · Total Paid:{" "}
                <b className="text-royal-700">{formatPaise(payments.data.studentSummary.totalSpentPaise)}</b> (
                {payments.data.studentSummary.successfulTransactions} success, {payments.data.studentSummary.pendingTransactions} pending,{" "}
                {payments.data.studentSummary.failedTransactions} failed)
              </span>
              <button type="button" onClick={() => setUserId("")} className="font-semibold text-royal-700 hover:underline">
                Show all students
              </button>
            </div>
          )}
        </div>

        {payments.loading && !payments.data ? (
          <CardSkeleton lines={7} className="border-0 shadow-none" />
        ) : payments.error ? (
          <div className="p-4">
            <ErrorState message={payments.error.message} onRetry={payments.reload} />
          </div>
        ) : !payments.data || payments.data.data.length === 0 ? (
          <EmptyState
            icon={<IndianRupee className="h-5 w-5" />}
            title="No payment transactions found"
            description={hasFilters ? "Try clearing or widening your filters." : "Transactions will appear here as students checkout."}
            className="m-4"
          />
        ) : (
          <>
            {/* Overview only; the payment page (row click) has the Razorpay IDs, contact, discount, subscription and timeline. */}
            <div className="stack-table overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-100 bg-surface text-left text-[11px] font-semibold uppercase tracking-wider text-navy-500">
                    <th className="px-4 py-2.5">Student</th>
                    <th className="px-4 py-2.5">Plan</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="w-8 px-2 py-2.5" aria-hidden />
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {payments.data.data.map((row: PaymentRow) => {
                    const st = PAYMENT_STATUS_META[row.paymentStatus] ?? PAYMENT_STATUS_META.pending;
                    const open = `/super-admin/revenue/payments/${row.id}`;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => router.push(open)}
                        className="group cursor-pointer transition hover:bg-surface/70"
                      >
                        <td className="px-4 py-2.5">
                          <Link href={open} onClick={(e) => e.stopPropagation()} className="font-semibold text-navy-900 group-hover:text-royal-700">
                            {row.student.name}
                          </Link>
                          {row.student.phone && <p className="text-xs tabular-nums text-navy-400">{row.student.phone}</p>}
                        </td>
                        <td className="px-4 py-2.5 text-navy-700">{row.purchasedPlan}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-navy-900">{formatPaise(row.paymentAmountPaise)}</td>
                        <td className="px-4 py-2.5">
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-xs text-navy-600">
                          {row.paymentDate ? formatDate(row.paymentDate, { day: "numeric", month: "short", year: "numeric" }) : "—"}
                        </td>
                        <td className="px-2 py-2.5 text-navy-300 group-hover:text-royal-600">
                          <ChevronRight className="h-4 w-4" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={payments.data.meta.page}
              pageSize={payments.data.meta.perPage}
              total={payments.data.meta.total}
              onPageChange={setPage}
              loading={payments.loading}
            />
          </>
        )}
      </Card>

      {/* Top Plans & Track Split */}
      {s && (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardHeader title="Top Packages" subtitle="Verified revenue by subscription plan (all-time)" />
            <CardBody>
              {topPlans.length ? (
                <BarList
                  items={topPlans.map((p) => ({ label: p.plan, value: p.amount, max: maxPlan, meta: `${p.count} sold` }))}
                  format={(v) => formatPaise(Math.round(v) * 100)}
                />
              ) : (
                <p className="text-sm text-navy-500">No verified sales yet.</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Revenue by Track" subtitle="Class packages vs entrance exam packages" />
            <CardBody>
              <BarList
                items={[
                  { label: "Entrance exams", value: s.totals.byTrack.entrance, max: Math.max(1, s.totals.allTime) },
                  { label: "Classes 1–12", value: s.totals.byTrack.class, max: Math.max(1, s.totals.allTime) },
                ]}
                format={(v) => formatPaise(Math.round(v) * 100)}
              />
            </CardBody>
          </Card>
        </div>
      )}
    </RequirePermission>
  );
}
