"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  Mail,
  Phone,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { EndBadge, WarningsChip, dateTime, span } from "@/components/admin/TestLogParts";
import { Avatar } from "@/components/common/Avatar";
import { Card } from "@/components/common/Card";
import { PaginationBar } from "@/components/common/Pagination";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { scoreColor } from "@/utils/scoreColor";

/** Dedicated per-student test log page: every test taken, marks, how submitted, and click-through to step-by-step log. */
export default function StudentTestLogsDetailPage() {
  const { userId } = useParams<{ userId: string }>();
  const [q, setQ] = useState("");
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

  const items = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const st = data?.meta.stats;
  const studentInfo = data?.meta.student ?? (items[0]?.student ? { ...items[0].student, courses: [] } : null);
  // The plan choices stay put while a plan is picked (each answer carries them again).
  const studentPlans = data?.meta.student?.plans;
  const freeTests = data?.meta.student?.freeTests;

  return (
    <RequirePermission perm="test_logs">
      <Link
        href="/super-admin/test-logs"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> All students
      </Link>

      {/* Student summary header card */}
      <Card className="mb-6 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={studentInfo?.name ?? "Student"} size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold text-navy-900">
                  {studentInfo?.name ?? (loading ? "Loading student…" : "Student")}
                </h1>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-navy-500">
                {studentInfo?.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-navy-400" />
                    {studentInfo.email}
                  </span>
                )}
                {studentInfo?.mobile && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-navy-400" />
                    {studentInfo.mobile}
                  </span>
                )}
              </div>
            </div>
          </div>
          {st && (
            <div className="rounded-xl bg-surface px-4 py-2.5 text-right">
              <p className="text-xs font-medium text-navy-500">Total tests taken</p>
              <p className="font-display text-2xl font-bold tabular-nums text-navy-900">{st.attempts}</p>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search test title" />
          {/* Phones: the two filters side by side under the search box. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center [&_select]:w-full [&_select]:min-w-0 sm:[&_select]:w-auto">
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className={selectSm} aria-label="Plan">
              <option value="">All plans</option>
              {(studentPlans ?? []).map((p) => (
                <option key={p.id} value={p.id}>{`${p.name}${p.status === "active" ? "" : ` (${p.status})`} · ${p.tests} test${p.tests === 1 ? "" : "s"}`}</option>
              ))}
              <option value="free">{`Free tests${freeTests != null ? ` · ${freeTests}` : ""}`}</option>
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectSm} aria-label="How the test ended">
              <option value="">{st ? `All tests (${st.attempts.toLocaleString("en-IN")})` : "All tests"}</option>
              <option value="in_progress">In progress</option>
              <option value="submitted">Submitted by student</option>
              <option value="time_up">Auto-submitted · time up</option>
              <option value="left_window">Auto-submitted · left the screen</option>
            </select>
          </div>
        </div>

        {loading && !data ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : !items.length ? (
          <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests found" description="No attempts match the selected filter." className="m-4" />
        ) : (
          <div className="stack-table overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                  <th className="px-4 py-3">Test</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Warnings</th>
                  <th className="px-4 py-3">How submitted</th>
                  <th className="px-4 py-3 text-right">Marks</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {items.map((a) => {
                  const pct = a.score != null && a.maxScore > 0 ? Math.max(0, (a.score / a.maxScore) * 100) : null;
                  return (
                    <tr key={a.id} className="hover:bg-surface/70">
                      <td className="max-w-[280px] px-4 py-3.5">
                        <p className="line-clamp-2 break-words font-semibold text-navy-900" title={a.test.title}>
                          {a.test.title}
                        </p>
                        <p className="text-xs text-navy-500">
                          {a.test.subject} · {a.test.questions} Q · {a.test.mode}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-navy-600">{dateTime(a.startedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-navy-600">{span(a.durationSeconds)}</td>
                      <td className="px-4 py-3.5">
                        <WarningsChip a={a} />
                      </td>
                      <td className="px-4 py-3.5">
                        <EndBadge a={a} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                        {a.score != null ? (
                          <div>
                            <span className="font-semibold text-navy-900">
                              {a.score}/{a.maxScore}
                            </span>
                            {pct != null && (
                              <span className="ml-1.5 text-xs font-semibold" style={{ color: scoreColor(pct, 100) }}>
                                ({pct.toFixed(0)}%)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-navy-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/super-admin/test-logs/${a.id}`}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-royal-700 hover:bg-royal-50"
                        >
                          Open log <ChevronRight className="h-3.5 w-3.5" />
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
