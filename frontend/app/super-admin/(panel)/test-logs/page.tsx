"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/hooks/useNavRouter";
import { CheckCheck, ChevronRight, ScrollText, ShieldAlert } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { EndBadge, WarningsChip, dateTime } from "@/components/admin/TestLogParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar } from "@/components/common/Pagination";
import { StudentIdBadge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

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

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
  });
};

export default function TestLogsPage() {
  return (
    <Suspense fallback={<CardSkeleton label="Loading test logs…" lines={8} />}>
      <TestLogsContent />
    </Suspense>
  );
}

function TestLogsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlFilter = filterFromParams(searchParams);

  const [q] = usePageSearch("Search student or test title");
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
  const statusFilter = !isFlaggedView && filter ? filter : undefined;

  const logsState = useAsync(
    () =>
      testLogService.list({
        page,
        q: search || undefined,
        flagged: isFlaggedView ? true : undefined,
        days: flaggedDays,
        status: statusFilter,
      }),
    [page, search, isFlaggedView, flaggedDays, statusFilter],
  );

  const onFilterChange = (next: LogFilter) => {
    setFilter(next);
    if (next === "flagged_7d") {
      router.replace("/dashboard/test-logs?flagged=1&days=7");
    } else if (next === "flagged") {
      router.replace("/dashboard/test-logs?flagged=1");
    } else if (next) {
      router.replace(`/dashboard/test-logs?status=${next}`);
    } else {
      router.replace("/dashboard/test-logs");
    }
  };

  const markAttemptReviewed = async (attemptId: string) => {
    setReviewingId(attemptId);
    try {
      await testLogService.reviewFlagged({ attemptId });
      logsState.reload();
    } finally {
      setReviewingId(null);
    }
  };

  const markAllReviewed = async () => {
    setReviewingAll(true);
    try {
      await testLogService.reviewFlagged({ days: flaggedDays });
      logsState.reload();
    } finally {
      setReviewingAll(false);
    }
  };

  const items = logsState.data?.data ?? [];
  const total = logsState.data?.meta.total ?? 0;
  const st = logsState.data?.meta.stats;
  const unreviewedCount = st?.unreviewedFlagged ?? 0;

  return (
    <RequirePermission perm="test_logs">
      <PageHeader
        title="Test logs"
        description={isFlaggedView ? "Flagged attempts — opening a log marks it reviewed." : "Step-by-step attempt logs, warnings and screen-lock events."}
        action={
          <SelectMenu
            size="sm"
            align="right"
            value={filter}
            onChange={(v) => onFilterChange(v as LogFilter)}
            ariaLabel="Filter test logs"
            className="w-44 sm:w-56"
            options={[
              { value: "", label: st ? `All logs (${st.attempts.toLocaleString("en-IN")})` : "All logs" },
              { value: "flagged_7d", label: "Flagged · Last 7 days" },
              { value: "flagged", label: "Flagged · All time" },
              { value: "in_progress", label: "In progress" },
              { value: "submitted", label: "Submitted by student" },
              { value: "time_up", label: "Auto-submitted · time up" },
              { value: "left_window", label: "Auto-submitted · left the screen" },
            ]}
          />
        }
      />

      {(isFlaggedView || unreviewedCount > 0) && st && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white px-3.5 py-2.5 shadow-card sm:px-4">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold",
              unreviewedCount > 0 ? "bg-warning-50 text-warning-800" : "bg-emerald-50 text-emerald-700",
            )}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {unreviewedCount > 0 ? `${unreviewedCount} flagged need${unreviewedCount === 1 ? "s" : ""} review` : "All flagged reviewed"}
          </span>
          {unreviewedCount > 0 && (
            <button
              type="button"
              disabled={reviewingAll}
              onClick={markAllReviewed}
              className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-700 transition hover:bg-surface disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
              {reviewingAll ? "Marking…" : "Mark all reviewed"}
            </button>
          )}
        </div>
      )}

      {logsState.loading && !logsState.data ? (
        <Card>
          <CardSkeleton label="Loading test logs…" lines={8} className="border-0 shadow-none" />
        </Card>
      ) : logsState.error ? (
        <Card className="p-4">
          <ErrorState message={logsState.error.message} onRetry={logsState.reload} />
        </Card>
      ) : !items.length ? (
        <Card className="p-4">
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title={isFlaggedView ? "No flagged logs" : "No test logs found"}
            description={isFlaggedView ? "No attempts with screen or warning flags match your filter." : "No test attempt logs match your search."}
          />
        </Card>
      ) : (
        <>
          {/* Mobile & tablet: separate compact card per log */}
          <ul className={cn("space-y-2 transition-opacity lg:hidden", logsState.loading && "opacity-60")} aria-busy={logsState.loading}>
            {items.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/dashboard/test-logs/${a.id}`}
                  className="flex items-center gap-2.5 rounded-xl border border-navy-100 bg-white px-3.5 py-2.5 shadow-card transition active:bg-primary-50/70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-navy-900">{a.student?.name ?? "Deleted student"}</span>
                      <StudentIdBadge id={a.student?.code} className="text-[11px]" />
                      {a.flagged && !a.flaggedReviewedAt && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-warning-500" title="Needs review" />}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-navy-600" title={a.test.title}>
                      {a.test.title}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-navy-500">
                      <WarningsChip a={a} />
                      <EndBadge a={a} />
                      <span>{shortDate(a.startedAt)}</span>
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-navy-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop table */}
          <Card className="hidden overflow-hidden lg:block">
            <div className="stack-table overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Test</th>
                    <th className="px-4 py-3">Started</th>
                    <th className="px-4 py-3">Warnings</th>
                    <th className="px-4 py-3">Submission</th>
                    <th className="px-4 py-3">Flagged</th>
                    <th className="px-4 py-3 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {items.map((a) => {
                    const logHref = `/dashboard/test-logs/${a.id}`;
                    const reviewed = Boolean(a.flaggedReviewedAt);
                    return (
                      <tr key={a.id} onClick={() => router.push(logHref)} className="cursor-pointer transition hover:bg-surface/80">
                        <td className="px-4 py-3">
                          <p className="flex items-center gap-1.5 font-semibold text-navy-900">
                            <span className="truncate">{a.student?.name ?? "Deleted student"}</span>
                            <StudentIdBadge id={a.student?.code} />
                          </p>
                          {a.student?.email && <p className="truncate text-xs text-navy-500">{a.student.email}</p>}
                        </td>
                        <td className="max-w-[260px] px-4 py-3">
                          <p className="line-clamp-2 break-words font-semibold text-navy-900" title={a.test.title}>
                            {a.test.title}
                          </p>
                          <p className="text-xs text-navy-500">
                            {a.test.subject ?? "General"} · {a.test.questions} Q
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-navy-600">{dateTime(a.startedAt)}</td>
                        <td className="px-4 py-3">
                          <WarningsChip a={a} />
                        </td>
                        <td className="px-4 py-3">
                          <EndBadge a={a} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {!a.flagged ? (
                            <span className="text-xs text-navy-400">—</span>
                          ) : reviewed ? (
                            <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-navy-500">Reviewed</span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-xs font-semibold text-warning-800">Needs review</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            {a.flagged && !reviewed && (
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
                            <Link href={logHref} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-royal-700 hover:bg-royal-50">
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
          </Card>

          {total > 30 && (
            <Card className="mt-3 overflow-hidden">
              <PaginationBar page={page} pageSize={30} total={total} onPageChange={setPage} loading={logsState.loading} className="border-t-0" />
            </Card>
          )}
        </>
      )}
    </RequirePermission>
  );
}
