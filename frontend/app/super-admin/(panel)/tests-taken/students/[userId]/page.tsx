"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { ArrowLeft, ClipboardList } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService, type TestLogAttempt } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { EndBadge, StudentTitle, span } from "@/components/admin/TestLogParts";
import { AttemptChip, TestAttemptCard, attemptTimeOf } from "@/components/admin/TestAttemptCard";
import { Card } from "@/components/common/Card";
import { PaginationBar } from "@/components/common/Pagination";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { testResultHref } from "@/utils/testResultPath";
import { scoreColor } from "@/utils/scoreColor";
import { cn } from "@/utils/cn";
import { useRouteParams } from "@/hooks/useRouteParams";

const pctOf = (a: TestLogAttempt) => (a.score != null && a.maxScore > 0 ? Math.max(0, (a.score / a.maxScore) * 100) : null);
const pctText = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)}%`);

/** One student's tests: who, their marks at a glance, then every test, newest first, each card showing its day; a card opens its result. */
export default function StudentTestLogsDetailPage() {
  const { userId } = useRouteParams<{ userId: string }>();
  const [q] = usePageSearch("Search test title");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  // Which plan's tests: "" = all, a plan id, or "free".
  const [plan, setPlan] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [search, status, plan]);

  const { data, loading, error, reload } = useAsync(
    () => testLogService.list({ page, userId, plan: plan || undefined, q: search || undefined, status: status || undefined }),
    [page, userId, plan, search, status],
  );

  const items = useMemo(() => data?.data ?? [], [data]);
  const total = data?.meta.total ?? 0;
  const st = data?.meta.stats;
  const studentInfo = data?.meta.student ?? (items[0]?.student ? { ...items[0].student, courses: [] } : null);
  // The plan choices stay put while a plan is picked (each answer carries them again).
  const studentPlans = data?.meta.student?.plans;
  const freeTests = data?.meta.student?.freeTests;

  const figures = [
    { label: "Tests", value: st ? st.attempts.toLocaleString("en-IN") : "…", color: undefined },
    { label: "Average", value: st ? pctText(st.avgPercent) : "…", color: st?.avgPercent != null ? scoreColor(st.avgPercent, 100) : undefined },
    { label: "Best", value: st ? pctText(st.bestPercent) : "…", color: st?.bestPercent != null ? scoreColor(st.bestPercent, 100) : undefined },
  ];

  return (
    <RequirePermission perm="test_logs">
      <Link href="/dashboard/tests-taken" className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900 sm:mb-3">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      {/* Until the first answer arrives the page is just the loader (below); then who, marks and filters. */}
      {data && (
      <>
      {/* Who, and their marks at a glance (for the tests the filters pick). Until the first answer only the loader shows. */}
      {data && (
      <>
      <Card className="mb-3 px-3 pb-3 pt-2 sm:mb-4 sm:px-4 sm:pb-4 sm:pt-2.5">
        {/* Just the name, the (grey) id and one tag — their class (or entrance if no class); everything else is on their profile. */}
        <StudentTitle name={studentInfo?.name ?? (loading ? "Loading student…" : "Student")} code={studentInfo?.code} courses={studentInfo?.courses?.slice(0, 1)} />
        <dl className="mt-2 grid grid-cols-3 gap-1.5 border-t border-navy-100 pt-2.5 sm:mt-2.5 sm:gap-2 sm:pt-3 lg:max-w-lg">
          {figures.map((f) => (
            <div key={f.label} className="min-w-0 rounded-xl bg-surface px-2 py-1.5 sm:px-3 sm:py-2">
              <dt className="truncate text-[10.5px] font-semibold uppercase tracking-wide text-navy-400 sm:text-[11px]">{f.label}</dt>
              <dd className="font-display text-base font-bold leading-tight tabular-nums text-navy-900 sm:text-lg" style={f.color ? { color: f.color } : undefined}>
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* Filters on their own line; the list below is its own card. */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <SelectMenu
          size="sm"
          value={plan}
          onChange={setPlan}
          ariaLabel="Plan"
          className="w-full sm:w-48"
          options={[
            { value: "", label: "All plans" },
            ...(studentPlans ?? []).map((p) => ({
              value: p.id,
              label: `${p.name}${p.status === "active" ? "" : ` (${p.status})`} · ${p.tests} test${p.tests === 1 ? "" : "s"}`,
            })),
            { value: "free", label: `Free tests${freeTests != null ? ` · ${freeTests}` : ""}` },
          ]}
        />
        <SelectMenu
          size="sm"
          align="right"
          value={status}
          onChange={setStatus}
          ariaLabel="How the test ended"
          className="w-full sm:w-52"
          options={[
            { value: "", label: st ? `All tests (${st.attempts.toLocaleString("en-IN")})` : "All tests" },
            { value: "in_progress", label: "In progress" },
            { value: "submitted", label: "Submitted by student" },
            { value: "time_up", label: "Auto-submitted · time up" },
          ]}
        />
      </div>
      </>
      )}
      </>
      )}

      {loading && !data ? (
        <CardSkeleton lines={6} label="Loading tests…" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : !items.length ? (
        <Card>
          <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests found" description="No attempts match the selected filter." className="m-4" />
        </Card>
      ) : (
        <div className={cn("space-y-4 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
              {/* One card per test (newest first): the marks ring, the name, marks · questions with the day on the right, then small chips. */}
              <ul className="space-y-2">
                {items.map((a) => {
                  const pct = pctOf(a);
                  return (
                    <li key={a.id}>
                      <TestAttemptCard
                        href={a.status === "in_progress" ? `/dashboard/test-logs/${a.id}` : testResultHref(a.id, userId)}
                        title={a.test.title}
                        pct={pct}
                        inProgress={a.status === "in_progress"}
                        summaryText={`${a.score != null ? `${a.score}/${a.maxScore} marks` : a.status === "in_progress" ? "In progress" : "No marks"} · ${a.test.questions} Q`}
                        dateIso={a.startedAt}
                        chips={
                          <>
                            {a.test.subject && <AttemptChip>{a.test.subject}</AttemptChip>}
                            <AttemptChip>{attemptTimeOf(a.startedAt)}</AttemptChip>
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
                  );
                })}
              </ul>
          {total > 30 && (
            <Card className="overflow-hidden">
              <PaginationBar page={page} pageSize={30} total={total} onPageChange={setPage} loading={loading} className="border-t-0" />
            </Card>
          )}
        </div>
      )}
    </RequirePermission>
  );
}
