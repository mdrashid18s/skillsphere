"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, ClipboardCheck, Mail, Phone } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput } from "@/components/admin/DataTable";
import { RankArt } from "@/components/performance/PerformanceSummary";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate, formatDuration } from "@/utils/format";
import { scoreColor } from "@/utils/scoreColor";

/** Detailed test results page for a single student: every test taken, marks, breakdown, time and submission status. */
export default function StudentResultsDetailPage() {
  const { userId } = useParams<{ userId: string }>();
  const router = useRouter();
  const { data, loading, error, reload } = useAsync(() => adminService.studentResults(userId), [userId]);
  const [q, setQ] = useState("");

  const student = data?.student;
  const allResults = data?.results ?? [];
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return allResults;
    return allResults.filter((r) => r.title.toLowerCase().includes(term));
  }, [allResults, q]);
  const pager = usePagination(rows, 15);

  const avgPercent = useMemo(() => {
    const scored = allResults.filter((r) => r.maxScore > 0);
    if (!scored.length) return null;
    const sum = scored.reduce((acc, r) => acc + Math.max(0, r.score) / r.maxScore, 0);
    return Math.round((sum / scored.length) * 1000) / 10;
  }, [allResults]);

  const tags = student ? (student.plans.length ? student.plans : student.courses) : [];

  return (
    <RequirePermission perm="results.view">
      <Link
        href="/super-admin/results"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> All students
      </Link>

      {/* Student summary header */}
      <Card className="mb-6 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={student?.name ?? "Student"} size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold text-navy-900">
                  {student?.name ?? (loading ? "Loading student…" : "Student")}
                </h1>
                {tags.map((tag) => (
                  <Badge key={tag} tone={student?.plans.length ? "accent" : "neutral"}>
                    {tag}
                  </Badge>
                ))}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-navy-500">
                {student?.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-navy-400" />
                    {student.email}
                  </span>
                )}
                {student?.mobile && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-navy-400" />
                    {student.mobile}
                  </span>
                )}
              </div>
            </div>
          </div>

          {!loading && data && (
            <div className="flex flex-wrap gap-3">
              {student?.rank && (
                <div className="flex items-center gap-2.5 rounded-xl bg-surface px-4 py-2.5">
                  <RankArt position={student.rank.position} className="h-9 w-9 shrink-0" />
                  <div className="text-right">
                    <p className="text-xs font-medium text-navy-500">
                      {student.rank.courseName ? `Rank (${student.rank.courseName})` : "Rank"}
                    </p>
                    <p className="font-display text-2xl font-bold leading-tight tabular-nums text-navy-900">
                      #{student.rank.position}
                      <span className="ml-1 text-xs font-medium text-navy-500">of {student.rank.of}</span>
                    </p>
                  </div>
                </div>
              )}
              <div className="rounded-xl bg-surface px-4 py-2.5 text-right">
                <p className="text-xs font-medium text-navy-500">Tests given</p>
                <p className="font-display text-2xl font-bold tabular-nums text-navy-900">{allResults.length}</p>
              </div>
              {avgPercent != null && (
                <div className="rounded-xl bg-surface px-4 py-2.5 text-right">
                  <p className="text-xs font-medium text-navy-500">Average score</p>
                  <p className="font-display text-2xl font-bold tabular-nums" style={{ color: scoreColor(avgPercent, 100) }}>
                    {avgPercent}%
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-navy-900">All test results</h2>
            <p className="text-xs text-navy-500">Click any test to inspect question-by-question activity logs.</p>
          </div>
          <SearchInput value={q} onChange={setQ} placeholder="Search test title" />
        </div>

        {loading && !data ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : !rows.length ? (
          <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="No test results found" description="No submitted tests match your search." className="m-4" />
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-sm">
              <thead>
                <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                  <th className="px-4 py-3">Test</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3">Breakdown</th>
                  <th className="px-4 py-3 text-right">Accuracy</th>
                  <th className="px-4 py-3 text-right">Time</th>
                  <th className="px-4 py-3 text-right">Warnings</th>
                  <th className="px-4 py-3">Submission</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-4 py-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {pager.items.map((r) => (
                  <tr
                    key={r.attemptId}
                    onClick={() => router.push(`/super-admin/test-logs/${r.attemptId}`)}
                    className="cursor-pointer transition hover:bg-surface/80"
                  >
                    <td className="max-w-[300px] px-4 py-3.5">
                      <span className="line-clamp-2 font-medium text-navy-900">{r.title}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums" style={{ color: scoreColor(Math.max(0, r.score), r.maxScore || 1) }}>
                      {r.score}/{r.maxScore}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-navy-600">
                      {r.correct != null ? (
                        <span className="inline-flex items-center gap-2">
                          <span className="font-semibold text-success-700">{r.correct}✓</span>
                          <span className="font-semibold text-danger-600">{r.incorrect ?? 0}✗</span>
                          <span className="text-navy-400">{r.unattempted ?? 0}–</span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-navy-700">{r.accuracy}%</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-navy-600">
                      {r.timeTakenSeconds != null ? formatDuration(r.timeTakenSeconds) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {r.focusLosses ? (
                          <Badge tone={r.focusLosses >= 3 ? "danger" : "warning"}>{r.focusLosses}×</Badge>
                        ) : (
                          <span className="text-navy-400">—</span>
                        )}
                        {!!r.lateAnswers && (
                          <span title="Answers synced after time up">
                            <Badge tone="warning">+{r.lateAnswers} late</Badge>
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {r.submitReason === "left_window" ? (
                        <Badge tone="danger">Auto (left test screen)</Badge>
                      ) : r.status === "auto_submitted" ? (
                        <Badge tone="warning">Auto (time up)</Badge>
                      ) : (
                        <Badge tone="success">Manual</Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-navy-600">
                      {formatDate(r.submittedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <ChevronRight className="inline h-4 w-4 text-navy-400" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
            pageSizeOptions={[15, 30, 50]}
          />
          </>
        )}
      </Card>
    </RequirePermission>
  );
}
