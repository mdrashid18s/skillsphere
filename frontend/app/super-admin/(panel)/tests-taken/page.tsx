"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/hooks/useNavRouter";
import { ChevronRight, ClipboardList } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar } from "@/components/common/Pagination";
import { StudentIdBadge } from "@/components/common/Badge";
import { PlanCount } from "@/components/admin/PlanCount";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

type AttemptStatusFilter = "" | "in_progress" | "submitted" | "time_up";

function statusFromParams(sp: URLSearchParams): AttemptStatusFilter {
  const s = sp.get("status");
  if (s === "in_progress" || s === "submitted" || s === "time_up") return s;
  return "";
}

/**
 * Tests taken (under Test Management):
 * Shows useful student test-taking data (attempts, live tests, plans and results) without proctoring logs.
 * Step-by-step test logs and flagged attempts live under Logs → Test Logs.
 */
export default function TestsTakenPage() {
  return (
    <Suspense fallback={<CardSkeleton label="Loading tests taken…" lines={8} />}>
      <TestsTakenContent />
    </Suspense>
  );
}

function TestsTakenContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasFlaggedParam = searchParams.get("flagged") === "1" || searchParams.get("flagged") === "true" || searchParams.get("status") === "left_window";
  const urlFilter = statusFromParams(searchParams);

  const [q] = usePageSearch("Search student name or phone");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AttemptStatusFilter>(urlFilter);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (hasFlaggedParam) {
      router.replace(`/dashboard/test-logs${window.location.search}`);
    }
  }, [hasFlaggedParam, router]);

  useEffect(() => {
    setFilter(urlFilter);
  }, [urlFilter]);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => setPage(1), [search, filter]);

  const studentsState = useAsync(
    () =>
      hasFlaggedParam
        ? Promise.resolve(null)
        : testLogService.students({ page, q: search || undefined, status: filter || undefined }),
    [page, search, filter, hasFlaggedParam],
  );

  const onFilterChange = (next: AttemptStatusFilter) => {
    setFilter(next);
    router.replace(next ? `/dashboard/tests-taken?status=${next}` : "/dashboard/tests-taken");
  };

  if (hasFlaggedParam) return null;

  const studentItems = studentsState.data?.data ?? [];
  const total = studentsState.data?.meta.total ?? 0;
  const st = studentsState.data?.meta.stats;
  const cardsView = !studentsState.error && studentItems.length > 0;

  return (
    <RequirePermission perm="test_logs">
      <PageHeader
        title="Tests taken"
        description="Students and their completed or live tests."
        action={
          <SelectMenu
            size="sm"
            align="right"
            value={filter}
            onChange={(v) => onFilterChange(v as AttemptStatusFilter)}
            ariaLabel="Filter tests taken"
            className="w-40 sm:w-52"
            options={[
              { value: "", label: st ? `All tests (${st.attempts.toLocaleString("en-IN")})` : "All students" },
              { value: "in_progress", label: "In progress" },
              { value: "submitted", label: "Submitted by student" },
              { value: "time_up", label: "Auto-submitted · time up" },
            ]}
          />
        }
      />

      <Card className={cn(cardsView && "no-hover border-0 bg-transparent shadow-none")}>
        {studentsState.loading && !studentsState.data ? (
          <CardSkeleton label="Loading tests taken…" lines={8} className="border-0 shadow-none" />
        ) : studentsState.error ? (
          <div className="p-4">
            <ErrorState message={studentsState.error.message} onRetry={studentsState.reload} />
          </div>
        ) : !studentItems.length ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No tests found"
            description="Students appear here as soon as they take a test."
            className="m-4"
          />
        ) : (
          <ul className={cn("grid gap-2 transition-opacity lg:grid-cols-2", studentsState.loading && "opacity-60")} aria-busy={studentsState.loading}>
            {studentItems.map((s) => (
              <li key={s.userId}>
                <Link
                  href={`/dashboard/tests-taken/students/${s.userId}`}
                  className="group flex items-center gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3 shadow-sm transition hover:border-navy-200 hover:shadow-card active:bg-primary-50/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-semibold capitalize text-navy-900 group-hover:text-royal-700 sm:text-[15px]">{s.name}</span>
                      <StudentIdBadge id={s.userCode} className="text-[11px]" />
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-navy-500">
                      <span>{s.lastTestAt ? `Last test · ${shortDate(s.lastTestAt)}` : "No test yet"}</span>
                      {s.inProgressCount > 0 && <span className="font-semibold text-info-700">{`· ${s.inProgressCount} live`}</span>}
                    </p>
                  </div>
                  <span className="hidden shrink-0 sm:block">
                    <PlanCount plans={s.plans ?? []} />
                  </span>
                  <TestsCount n={s.testsCount} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-navy-300 group-hover:text-royal-600" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {total > 30 && (
          <div className={cn(cardsView && "mt-3 overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card")}>
            <PaginationBar page={page} pageSize={30} total={total} onPageChange={setPage} loading={studentsState.loading} className={cn(cardsView && "border-t-0")} />
          </div>
        )}
      </Card>
    </RequirePermission>
  );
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

function TestsCount({ n }: { n: number }) {
  return (
    <span className="inline-flex shrink-0 flex-col items-end leading-none" title={`${n} test${n === 1 ? "" : "s"} taken`}>
      <span className="font-display text-lg font-bold tabular-nums text-navy-900">{n.toLocaleString("en-IN")}</span>
      <span className="mt-0.5 text-[10.5px] font-medium text-navy-400">{n === 1 ? "test" : "tests"}</span>
    </span>
  );
}
