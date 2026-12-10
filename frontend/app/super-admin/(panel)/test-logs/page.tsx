"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCheck, ChevronRight, ClipboardList, ShieldAlert } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { EndBadge, WarningsChip, dateTime } from "@/components/admin/TestLogParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar } from "@/components/common/Pagination";
import { Avatar } from "@/components/common/Avatar";
import { PlanCount } from "@/components/admin/PlanCount";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

type LogFilter = "" | "flagged_7d" | "flagged" | "in_progress" | "submitted" | "time_up" | "left_window";

function filterFromParams(sp: URLSearchParams): LogFilter {
  if (sp.get("flagged") === "1" || sp.get("flagged") === "true") {
    return sp.get("days") === "7" ? "flagged_7d" : "flagged";
  }
  const s = sp.get("status");
  if (s === "in_progress" || s === "submitted" || s === "time_up" || s === "left_window") {
    return s;
  }
  return "";
}

/**
 * Test logs index:
 * - Default view: one row per student, clicking a row opens that student's full test history.
 * - Flagged view (`?flagged=1&days=7` from Dashboard): lists the exact flagged test attempts
 *   so counts match 1:1 and opening/reviewing an attempt clears it from Needs your attention.
 */
export default function TestLogsPage() {
  return (
    <Suspense fallback={<CardSkeleton lines={8} />}>
      <TestLogsContent />
    </Suspense>
  );
}

function TestLogsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlFilter = filterFromParams(searchParams);

  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<LogFilter>(urlFilter);
  const [page, setPage] = useState(1);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewingAll, setReviewingAll] = useState(false);

  useEffect(() => {
    setFilter(urlFilter);
  }, [urlFilter]);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => setPage(1), [search, filter]);

  const isFlaggedView = filter === "flagged_7d" || filter === "flagged";
  const flaggedDays = filter === "flagged_7d" ? 7 : undefined;

  const studentsState = useAsync(
    () =>
      isFlaggedView
        ? Promise.resolve(null)
        : testLogService.students({ page, q: search || undefined, status: filter || undefined }),
    [page, search, filter, isFlaggedView],
  );

  const flaggedState = useAsync(
    () =>
      !isFlaggedView
        ? Promise.resolve(null)
        : testLogService.list({ page, q: search || undefined, flagged: true, days: flaggedDays }),
    [page, search, filter, isFlaggedView, flaggedDays],
  );

  const onFilterChange = (next: LogFilter) => {
    setFilter(next);
    if (next === "flagged_7d") {
      router.replace("/super-admin/test-logs?flagged=1&days=7");
    } else if (next === "flagged") {
      router.replace("/super-admin/test-logs?flagged=1");
    } else if (next) {
      router.replace(`/super-admin/test-logs?status=${next}`);
    } else {
      router.replace("/super-admin/test-logs");
    }
  };

  const markAttemptReviewed = async (attemptId: string) => {
    setReviewingId(attemptId);
    try {
      await testLogService.reviewFlagged({ attemptId });
      flaggedState.reload();
    } finally {
      setReviewingId(null);
    }
  };

  const markAllReviewed = async () => {
    setReviewingAll(true);
    try {
      await testLogService.reviewFlagged({ days: flaggedDays });
      flaggedState.reload();
    } finally {
      setReviewingAll(false);
    }
  };

  const activeData = isFlaggedView ? flaggedState.data : studentsState.data;
  const loading = isFlaggedView ? flaggedState.loading : studentsState.loading;
  const error = isFlaggedView ? flaggedState.error : studentsState.error;
  const reload = isFlaggedView ? flaggedState.reload : studentsState.reload;

  const studentItems = studentsState.data?.data ?? [];
  const flaggedItems = flaggedState.data?.data ?? [];
  const total = activeData?.meta.total ?? 0;
  const st = activeData?.meta.stats;
  const unreviewedCount = st?.unreviewedFlagged ?? 0;

  return (
    <RequirePermission perm="test_logs">
      <PageHeader
        title="Test logs"
        description={
          isFlaggedView
            ? "Tests flagged for leaving the screen or tab-switch warnings. Opening a test log marks it as reviewed."
            : "Every student who has taken tests. Click any student row to inspect all of their tests, marks, how each test ended, and step-by-step activity logs."
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder={isFlaggedView ? "Search student or test title" : "Search student name, email or phone"}
          />
          <div className="flex flex-wrap items-center gap-2">
            {isFlaggedView && st && (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    unreviewedCount > 0 ? "bg-warning-50 text-warning-800" : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {unreviewedCount > 0
                    ? `${unreviewedCount} need${unreviewedCount === 1 ? "s" : ""} review`
                    : "All reviewed"}
                </span>
                {unreviewedCount > 0 && (
                  <button
                    type="button"
                    disabled={reviewingAll}
                    onClick={markAllReviewed}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-700 transition hover:bg-surface disabled:opacity-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                    {reviewingAll ? "Marking…" : "Mark all reviewed"}
                  </button>
                )}
              </>
            )}
            <select
              value={filter}
              onChange={(e) => onFilterChange(e.target.value as LogFilter)}
              className={selectSm}
              aria-label="Filter test logs"
            >
              <option value="">
                {!isFlaggedView && st ? `All tests (${st.attempts.toLocaleString("en-IN")})` : "All students"}
              </option>
              <option value="flagged_7d">Flagged · Last 7 days</option>
              <option value="flagged">Flagged · All time</option>
              <option value="in_progress">In progress</option>
              <option value="submitted">Submitted by student</option>
              <option value="time_up">Auto-submitted · time up</option>
              <option value="left_window">Auto-submitted · left the screen</option>
            </select>
          </div>
        </div>

        {loading && !activeData ? (
          <CardSkeleton lines={8} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : isFlaggedView ? (
          !flaggedItems.length ? (
            <EmptyState
              icon={<ShieldAlert className="h-5 w-5" />}
              title="No flagged tests"
              description={
                filter === "flagged_7d"
                  ? "No tests were flagged in the last 7 days."
                  : "No tests with screen or warning flags match your filter."
              }
              className="m-4"
            />
          ) : (
            <div className="stack-table overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Test</th>
                    <th className="px-4 py-3">Started</th>
                    <th className="px-4 py-3">Warnings</th>
                    <th className="px-4 py-3">How submitted</th>
                    <th className="px-4 py-3">Review</th>
                    <th className="px-4 py-3 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {flaggedItems.map((a) => {
                    const logHref = `/super-admin/test-logs/${a.id}`;
                    const reviewed = Boolean(a.flaggedReviewedAt);
                    return (
                      <tr
                        key={a.id}
                        onClick={() => router.push(logHref)}
                        className="cursor-pointer transition hover:bg-surface/80"
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar name={a.student?.name ?? "Student"} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-navy-900">{a.student?.name ?? "Deleted student"}</p>
                              {a.student?.email && <p className="truncate text-xs text-navy-500">{a.student.email}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5">
                          <p className="line-clamp-2 break-words font-semibold text-navy-900" title={a.test.title}>
                            {a.test.title}
                          </p>
                          <p className="text-xs text-navy-500">
                            {a.test.subject ?? "General"} · {a.test.questions} Q
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-navy-600">{dateTime(a.startedAt)}</td>
                        <td className="px-4 py-3.5">
                          <WarningsChip a={a} />
                        </td>
                        <td className="px-4 py-3.5">
                          <EndBadge a={a} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          {reviewed ? (
                            <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-navy-500">
                              Reviewed
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-xs font-semibold text-warning-800">
                              Needs review
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            {!reviewed && (
                              <button
                                type="button"
                                disabled={reviewingId === a.id}
                                onClick={() => markAttemptReviewed(a.id)}
                                className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-700 hover:bg-surface disabled:opacity-50"
                                title="Mark reviewed without opening"
                              >
                                {reviewingId === a.id ? "…" : "Mark reviewed"}
                              </button>
                            )}
                            <Link
                              href={logHref}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-royal-700 hover:bg-royal-50"
                            >
                              Open log <ChevronRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : !studentItems.length ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No students found"
            description="Students appear here as soon as they start a test."
            className="m-4"
          />
        ) : (
          <div className="stack-table overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Email &amp; Phone</th>
                  <th className="px-4 py-3 text-right">Tests given</th>
                  <th className="px-4 py-3 text-center">Warnings</th>
                  <th className="px-4 py-3">Last test</th>
                  <th className="px-4 py-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {studentItems.map((s) => {
                  const detailHref = `/super-admin/test-logs/students/${s.userId}`;
                  return (
                    <tr
                      key={s.userId}
                      onClick={() => router.push(detailHref)}
                      className="cursor-pointer transition hover:bg-surface/80"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={s.name} size="sm" />
                          <span className="font-semibold text-navy-900">{s.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <PlanCount plans={s.plans ?? []} />
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-navy-700">{s.email || "—"}</p>
                        {s.mobile && <p className="mt-0.5 text-xs tabular-nums text-navy-500">{s.mobile}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <span className="font-display font-bold tabular-nums text-navy-900">{s.testsCount}</span>
                        <span className="ml-1 text-xs text-navy-500">{s.testsCount === 1 ? "test" : "tests"}</span>
                        {s.inProgressCount > 0 && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-info-50 px-2 py-0.5 text-[11px] font-semibold text-info-700">
                            {s.inProgressCount} live
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {(() => {
                          const n = Math.max(s.warningsCount, s.leftWindowCount);
                          const unrev = s.unreviewedFlaggedCount ?? 0;
                          return (
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={`inline-grid min-w-[2rem] place-items-center rounded-lg px-2 py-0.5 text-sm font-bold tabular-nums ${
                                  s.leftWindowCount > 0 ? "bg-danger-50 text-danger-700" : n > 0 ? "bg-warning-50 text-warning-700" : "text-navy-300"
                                }`}
                                title={
                                  n
                                    ? `${n} test${n === 1 ? "" : "s"} with warnings${
                                        s.leftWindowCount ? ` · ${s.leftWindowCount} auto-submitted for leaving the screen` : ""
                                      }`
                                    : "No warnings"
                                }
                              >
                                {n}
                              </span>
                              {unrev > 0 && (
                                <span
                                  className="rounded-full bg-warning-100 px-1.5 py-0.5 text-[10px] font-semibold text-warning-800"
                                  title={`${unrev} unreviewed flagged test${unrev === 1 ? "" : "s"}`}
                                >
                                  {unrev} new
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-navy-600">
                        {s.lastTestAt ? dateTime(s.lastTestAt) : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={detailHref}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-royal-700 hover:bg-royal-50"
                        >
                          View tests <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar page={page} pageSize={30} total={total} onPageChange={setPage} loading={loading} />
      </Card>
    </RequirePermission>
  );
}
