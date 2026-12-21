"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";

import { useRouter } from "@/hooks/useNavRouter";
import { ArrowLeft, ArrowRight, ChevronRight, ClipboardCheck, Mail, PenSquare, Phone, TrendingUp, Trophy } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Avatar } from "@/components/common/Avatar";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { testResultHref } from "@/utils/testResultPath";
import { formatDate, formatDuration } from "@/utils/format";
import { scoreColor } from "@/utils/scoreColor";
import { useRouteParams } from "@/hooks/useRouteParams";

/** Detailed test results page for a single student: every test taken, marks, breakdown, time and submission status. */
export default function StudentResultsDetailPage() {
  const { userId } = useRouteParams<{ userId: string }>();
  const router = useRouter();
  const { data, loading, error, reload } = useAsync(() => adminService.studentResults(userId), [userId]);
  const [q] = usePageSearch("Search test title");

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
    <RequirePermission perm="results">
      <Link
        href="/dashboard/results"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      {/* Who, then rank · tests · average in three tiles */}
      <Card className="mb-4 overflow-hidden">
        <div className="flex items-center gap-3 p-4 sm:gap-4 sm:p-5">
          <Avatar name={student?.name ?? "Student"} size="md" className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="font-display text-lg font-bold leading-tight text-navy-900 sm:text-xl">
                {student?.name ?? (loading ? "Loading student…" : "Student")}
              </h1>
              <StudentIdBadge id={student?.userCode} className="text-[11px]" />
              {tags.map((tag) => (
                <Badge key={tag} tone={student?.plans.length ? "accent" : "info"} className="px-2 py-px text-[11px]">
                  {tag}
                </Badge>
              ))}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-navy-500 sm:text-sm">
              {student?.email && (
                <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere]">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-navy-400" />
                  {student.email}
                </span>
              )}
              {student?.mobile && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-navy-400" />
                  {student.mobile}
                </span>
              )}
            </div>
          </div>
        </div>

        {!loading && data && (
          <div className="grid grid-cols-3 gap-2 border-t border-navy-100 p-3 sm:gap-3 sm:p-4">
            <Tile icon={<Trophy className="h-3.5 w-3.5 text-gold-600" />} label="Rank">
              {student?.rank ? (
                <>
                  <span>{`#${student.rank.position}`}</span>
                  <span className="ml-1 text-xs font-medium text-navy-500">{`/ ${student.rank.of}`}</span>
                  {student.rank.courseName && <span className="block truncate text-[11px] font-medium leading-4 text-navy-500">{`(${student.rank.courseName})`}</span>}
                </>
              ) : (
                <span className="text-navy-300">—</span>
              )}
            </Tile>
            <Tile icon={<PenSquare className="h-3.5 w-3.5 text-navy-400" />} label="Tests given">
              {allResults.length}
            </Tile>
            <Tile icon={<TrendingUp className="h-3.5 w-3.5 text-navy-400" />} label="Avg score">
              {avgPercent != null ? <span style={{ color: scoreColor(avgPercent, 100) }}>{`${avgPercent}%`}</span> : <span className="text-navy-300">—</span>}
            </Tile>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2 border-b border-navy-100 px-4 py-3 sm:px-5">
          <h2 className="font-display text-[15px] font-semibold text-navy-900">All test results</h2>
          {data && <span className="rounded-md bg-navy-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-navy-600">{`(${allResults.length})`}</span>}
        </div>

        {loading && !data ? (
          <CardSkeleton label="Loading results…" lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : !rows.length ? (
          <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="No test results found" description="No submitted tests match your search." className="m-4" />
        ) : (
          <>
          {/* Phones and tablets: the test and its marks; the full log opens on tap. */}
          <ul className="divide-y divide-navy-100 lg:hidden">
            {pager.items.map((r) => (
              <li key={r.attemptId}>
                <Link href={testResultHref(r.attemptId, userId)} className="flex items-center gap-3 px-4 py-3.5 transition active:bg-primary-50/70">
                  <span className="min-w-0 flex-1 line-clamp-2 text-sm font-semibold text-navy-900">{r.title}</span>
                  <span className="shrink-0 text-sm font-bold tabular-nums" style={{ color: scoreColor(Math.max(0, r.score), r.maxScore || 1) }}>
                    {`${r.score}/${r.maxScore}`}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-navy-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <div className="stack-table hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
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
                    onClick={() => router.push(testResultHref(r.attemptId, userId))}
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

/** One small figure: icon and label on top, the number under them. */
function Tile({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-navy-100 bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5">
      <p className="flex items-center gap-1 truncate text-[11px] font-medium text-navy-500 sm:text-xs">
        {icon}
        <span className="truncate">{label}</span>
      </p>
      <div className="mt-1 font-display text-xl font-bold leading-tight tabular-nums text-navy-900 sm:text-2xl">{children}</div>
    </div>
  );
}
