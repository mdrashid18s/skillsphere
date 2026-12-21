"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/hooks/useNavRouter";
import { FileCheck2 } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService, type TestLogAttempt } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { EndBadge, span } from "@/components/admin/TestLogParts";
import { AttemptChip, TestAttemptCard, attemptTimeOf } from "@/components/admin/TestAttemptCard";
import { PaginationBar } from "@/components/common/Pagination";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";
import { testResultHref } from "@/utils/testResultPath";
import { StudentIdBadge } from "@/components/common/Badge";

type ResultFilter = "completed" | "submitted" | "time_up" | "left_window";
const FILTERS: ResultFilter[] = ["completed", "submitted", "time_up", "left_window"];

const pctOf = (a: TestLogAttempt) => (a.score != null && a.maxScore > 0 ? Math.max(0, (a.score / a.maxScore) * 100) : null);

/**
 * Test Management → Test results: every finished test of every student, newest first. One opens the
 * full result (marks and each question with the student's answer) at /dashboard/test-results/{id}.
 */
export default function TestResultsPage() {
  return (
    <Suspense fallback={<CardSkeleton label="Loading test results…" lines={8} />}>
      <TestResultsContent />
    </Suspense>
  );
}

function TestResultsContent() {
  const router = useRouter();
  const urlStatus = useSearchParams().get("status") as ResultFilter | null;
  const filter: ResultFilter = urlStatus && FILTERS.includes(urlStatus) ? urlStatus : "completed";

  const [q] = usePageSearch("Search student or test");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [search, filter]);

  const { data, loading, error, reload } = useAsync(() => testLogService.list({ page, q: search || undefined, status: filter }), [page, search, filter]);
  const items = data?.data ?? [];
  const total = data?.meta.total ?? 0;

  return (
    <RequirePermission perm="test_logs">
      <PageHeader
        title="Test results"
        description="Every test submitted by students."
        action={
          <SelectMenu
            size="sm"
            align="right"
            value={filter}
            onChange={(v) => router.replace(v === "completed" ? "/dashboard/test-results" : `/dashboard/test-results?status=${v}`)}
            ariaLabel="Filter test results"
            className="w-44 sm:w-56"
            options={[
              { value: "completed", label: data && filter === "completed" ? `All results (${total.toLocaleString("en-IN")})` : "All results" },
              { value: "submitted", label: "Submitted by student" },
              { value: "time_up", label: "Auto-submitted · time up" },
              { value: "left_window", label: "Auto-submitted · left the screen" },
            ]}
          />
        }
      />

      {loading && !data ? (
        <Card>
          <CardSkeleton label="Loading test results…" lines={8} className="border-0 shadow-none" />
        </Card>
      ) : error ? (
        <Card className="p-4">
          <ErrorState message={error.message} onRetry={reload} />
        </Card>
      ) : !items.length ? (
        <Card className="p-4">
          <EmptyState icon={<FileCheck2 className="h-5 w-5" />} title="No results yet" description={search ? "Try another search." : "Submitted tests will appear here."} />
        </Card>
      ) : (
        <ul className={cn("grid gap-2 transition-opacity lg:grid-cols-2", loading && "opacity-60")} aria-busy={loading}>
          {items.map((a) => (
            <li key={a.id} className="min-w-0">
              <TestAttemptCard
                href={testResultHref(a.id, a.student?.id)}
                title={a.test.title}
                pct={pctOf(a)}
                summaryText={`${a.student?.name ?? "Deleted student"} · ${a.score != null ? `${Math.max(0, a.score)}/${a.maxScore}` : "No marks"}`}
                dateIso={a.submittedAt ?? a.startedAt}
                chips={
                  <>
                    {a.student?.code && <StudentIdBadge id={a.student.code} className="text-[11px]" />}
                    {a.test.subject && <AttemptChip>{a.test.subject}</AttemptChip>}
                    <AttemptChip>{attemptTimeOf(a.submittedAt ?? a.startedAt)}</AttemptChip>
                    {a.durationSeconds > 0 && <AttemptChip>{span(a.durationSeconds)}</AttemptChip>}
                  </>
                }
                trailing={
                  <span className="hidden shrink-0 md:inline-flex">
                    <EndBadge a={a} />
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      )}

      {total > 30 && (
        <Card className="mt-3 overflow-hidden">
          <PaginationBar page={page} pageSize={30} total={total} onPageChange={setPage} loading={loading} className="border-t-0" />
        </Card>
      )}
    </RequirePermission>
  );
}
