"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ClipboardList } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { dateTime } from "@/components/admin/TestLogParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar } from "@/components/common/Pagination";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

/**
 * Test logs index: one row per student (never repeated), showing their course, email, mobile and test summary.
 * Clicking a row opens that student's dedicated test-history & logs page.
 */
export default function TestLogsPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [search, status]);

  const { data, loading, error, reload } = useAsync(
    () => testLogService.students({ page, q: search || undefined, status: status || undefined }),
    [page, search, status],
  );
  const items = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const st = data?.meta.stats;

  return (
    <RequirePermission perm="results.view">
      <PageHeader
        title="Test logs"
        description="Every student who has taken tests. Click any student row to inspect all of their tests, marks, how each test ended, and step-by-step activity logs."
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search student name, email or phone" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectSm} aria-label="Filter by test status">
              <option value="">{st ? `All tests (${st.attempts.toLocaleString("en-IN")})` : "All tests"}</option>
              <option value="in_progress">In progress</option>
              <option value="submitted">Submitted by student</option>
              <option value="time_up">Auto-submitted · time up</option>
              <option value="left_window">Auto-submitted · left the screen</option>
            </select>
          </div>
        </div>

        {loading && !data ? (
          <CardSkeleton lines={8} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : !items.length ? (
          <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No students found" description="Students appear here as soon as they start a test." className="m-4" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course / Exam</th>
                  <th className="px-4 py-3">Email &amp; Phone</th>
                  <th className="px-4 py-3 text-right">Tests given</th>
                  <th className="px-4 py-3">Flags</th>
                  <th className="px-4 py-3">Last test</th>
                  <th className="px-4 py-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {items.map((s) => {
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
                        {s.courses.length ? (
                          <div className="flex flex-wrap gap-1">
                            {s.courses.map((c) => (
                              <Badge key={c} tone="accent">
                                {c}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-navy-400">—</span>
                        )}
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
                      <td className="px-4 py-3.5">
                        {s.leftWindowCount > 0 ? (
                          <Badge tone="danger">{s.leftWindowCount} left screen</Badge>
                        ) : s.warningsCount > 0 ? (
                          <Badge tone="warning">{s.warningsCount} warnings</Badge>
                        ) : (
                          <span className="text-xs text-navy-400">Clean</span>
                        )}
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
