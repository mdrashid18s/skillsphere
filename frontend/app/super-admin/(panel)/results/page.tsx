"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ClipboardCheck } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { catalogService } from "@/services/catalog.service";
import type { AdminResultStudent } from "@/types/admin";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { RankArt } from "@/components/performance/PerformanceSummary";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

/** Pick the rank matching the currently selected Class / Entrance filter (falling back to primary rank). */
function rankForFilter(r: AdminResultStudent, track: "all" | "class" | "entrance", scope: string) {
  if (track === "all") return r.rank ?? null;
  const list = r.courseRanks ?? [];
  const hit = list.find((c) => c.category === track && (scope === "all" || (c.courseName ?? "").toLowerCase() === scope.toLowerCase()));
  if (hit) return hit;
  if (r.rank?.courseName) {
    const primaryIsClass = /^Class\s+/i.test(r.rank.courseName);
    const primaryTrack = primaryIsClass ? "class" : "entrance";
    if (primaryTrack === track && (scope === "all" || r.rank.courseName.toLowerCase() === scope.toLowerCase())) {
      return r.rank;
    }
  }
  return null;
}

/**
 * Test results index: one row per student (never repeated), showing rank, name,
 * active plan / course, email and phone. Clicking a student opens their full test results page.
 */
export default function AdminResultsPage() {
  const router = useRouter();
  const { data, loading, error, reload } = useAsync(() => adminService.resultStudents(), []);
  const { data: catalogClasses } = useAsync(() => catalogService.classes().catch(() => []), []);
  const { data: catalogExams } = useAsync(() => catalogService.exams().catch(() => []), []);

  const [q, setQ] = useState("");
  const [track, setTrack] = useState<"all" | "class" | "entrance">("all");
  const [scope, setScope] = useState("all");

  const classOptions = useMemo(() => {
    const names = new Set<string>((catalogClasses ?? []).map((c) => c.name));
    for (const s of data ?? []) {
      for (const cr of s.courseRanks ?? []) {
        if (cr.category === "class" && cr.courseName) names.add(cr.courseName);
      }
    }
    return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [catalogClasses, data]);

  const examOptions = useMemo(() => {
    const names = new Set<string>((catalogExams ?? []).map((e) => e.shortName));
    for (const s of data ?? []) {
      for (const cr of s.courseRanks ?? []) {
        if (cr.category === "entrance" && cr.courseName) names.add(cr.courseName);
      }
    }
    return [...names];
  }, [catalogExams, data]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data ?? [])
      .map((r) => ({ student: r, shownRank: rankForFilter(r, track, scope) }))
      .filter(({ student: r, shownRank }) => {
        if (track !== "all" && !shownRank) return false;
        if (!term) return true;
        return `${r.name} ${r.email} ${r.mobile ?? ""} ${r.plans.join(" ")} ${r.courses.join(" ")} ${shownRank ? `#${shownRank.position} ${shownRank.courseName ?? ""}` : ""}`
          .toLowerCase()
          .includes(term);
      })
      .sort((a, b) => {
        const pa = a.shownRank?.position ?? Number.MAX_SAFE_INTEGER;
        const pb = b.shownRank?.position ?? Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        const avgA = a.shownRank?.avgPct ?? -1;
        const avgB = b.shownRank?.avgPct ?? -1;
        if (avgA !== avgB) return avgB - avgA;
        return (b.student.testsCount ?? 0) - (a.student.testsCount ?? 0);
      });
  }, [data, q, track, scope]);
  const pager = usePagination(rows, 15);

  return (
    <RequirePermission perm="results.view">
      <PageHeader title="Test results" description="Select a student to see every test they submitted and detailed scores." />
      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search student name, plan, email or phone" />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={track}
              onChange={(e) => {
                setTrack(e.target.value as "all" | "class" | "entrance");
                setScope("all");
              }}
              className={selectSm}
              aria-label="Filter by course type"
            >
              <option value="all">Class &amp; Entrance (All)</option>
              <option value="class">Class</option>
              <option value="entrance">Entrance</option>
            </select>

            {track === "class" && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className={selectSm}
                aria-label="Filter by specific class"
              >
                <option value="all">All classes</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            {track === "entrance" && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className={selectSm}
                aria-label="Filter by specific entrance exam"
              >
                <option value="all">All entrance exams</option>
                {examOptions.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        {loading ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : !rows.length ? (
          <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="No results match" description="Try another class, entrance exam or search term." className="m-4" />
        ) : (
          <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-navy-100 text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {pager.items.map(({ student: r, shownRank }) => {
                  const detailHref = `/super-admin/results/students/${r.userId}`;
                  const planList = r.plans.length ? r.plans : r.courses;
                  return (
                    <tr
                      key={r.userId}
                      onClick={() => router.push(detailHref)}
                      className="cursor-pointer transition hover:bg-surface/80"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5">
                        {shownRank ? (
                          <div className="flex items-center gap-2">
                            <RankArt position={shownRank.position} className="h-7 w-7 shrink-0" />
                            <div className="leading-tight">
                              <span className="font-display text-sm font-bold tabular-nums text-navy-900">
                                #{shownRank.position}
                              </span>
                              <span className="ml-1 text-xs tabular-nums text-navy-500">of {shownRank.of}</span>
                              {shownRank.courseName && (
                                <p className="text-[11px] text-navy-400">{shownRank.courseName}</p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-navy-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={r.name} size="sm" />
                          <span className="font-semibold text-navy-900">{r.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {planList.length ? (
                          <div className="flex flex-wrap gap-1">
                            {planList.map((p) => (
                              <Badge key={p} tone={r.plans.length ? "accent" : "neutral"}>
                                {p}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <Badge tone="neutral">Free</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-navy-700">{r.email || "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-navy-700">{r.mobile || "—"}</td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={detailHref}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-royal-700 hover:bg-royal-50"
                        >
                          View results <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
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
