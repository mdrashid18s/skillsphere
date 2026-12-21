"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BookOpenText, CheckCircle2, FileQuestion, Upload } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { http } from "@/services/http";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Card, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { StatStrip, StatStripItem } from "@/components/dashboard/StatStrip";
import { cn } from "@/utils/cn";

interface ContentHealth {
  target: number;
  summary: { topics: number; ready: number; empty: number; questionsNeeded: number };
  owners: { name: string; category: "class" | "entrance"; questions: number; topics: number; readyTopics: number; questionsNeeded: number; notes: number }[];
  topics: { topicId: string; owner: string; category: string; subject: string; topic: string; easy: number; medium: number; hard: number; total: number; missing: number }[];
}

/** Red below half the target, amber below the target, green when a full test can come from this topic alone. */
const tone = (n: number, target: number) => (n >= target ? "text-success-700 bg-success-50" : n >= target / 2 ? "text-warning-700 bg-warning-50" : "text-danger-700 bg-danger-50");
const bar = (n: number, target: number) => (n >= target ? "bg-success-500" : n >= target / 2 ? "bg-warning-500" : "bg-danger-500");

/** Where questions or notes are missing, so the content team knows what to add next. */
export default function ContentHealthPage() {
  const { data, loading, error, reload } = useAsync(() => http.get<ContentHealth>("/admin/content-health"), []);
  const [owner, setOwner] = useState("all");
  const [q] = usePageSearch("Search subject or topic");
  const [onlyShort, setOnlyShort] = useState(true);

  const rows = useMemo(
    () =>
      (data?.topics ?? [])
        .filter((r) => (owner === "all" || r.owner === owner) && (!onlyShort || r.missing > 0) && `${r.subject} ${r.topic}`.toLowerCase().includes(q.trim().toLowerCase()))
        .sort((a, b) => a.total - b.total),
    [data, owner, q, onlyShort],
  );
  const ownersPager = usePagination(data?.owners ?? [], 10);
  const { user } = useAuth();
  const mayImport = can(user, "import.add");
  const mayNotes = can(user, "notes");
  const topicsPager = usePagination(rows, 20);

  return (
    <RequirePermission perm="content_health">
      <PageHeader
        title="Content health"
        description={data ? `Target: ${data.target} questions / topic.` : "Questions & notes per topic."}
        action={
          mayImport && (
            <ButtonLink size="sm" href="/dashboard/import" leftIcon={<Upload className="h-4 w-4" />}>
              Bulk import
            </ButtonLink>
          )
        }
      />

      {loading && !data ? (
        <CardSkeleton label="Loading content health…" lines={6} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load content health."} onRetry={reload} />
      ) : (
        <div className="space-y-3 sm:space-y-4">
          <StatStrip className="grid-cols-2 lg:grid-cols-4">
            <StatStripItem tone="indigo" icon={<FileQuestion />} label="Topics" value={data.summary.topics.toLocaleString("en-IN")} />
            <StatStripItem tone="success" icon={<CheckCircle2 />} label="Ready (full test)" value={data.summary.ready.toLocaleString("en-IN")} />
            <StatStripItem tone="danger" icon={<AlertTriangle />} label="With no questions" value={data.summary.empty.toLocaleString("en-IN")} />
            <StatStripItem tone="warning" icon={<Upload />} label="Questions still needed" value={data.summary.questionsNeeded.toLocaleString("en-IN")} />
          </StatStrip>

          <Card>
            <CardHeader className="pb-2.5 sm:pb-3" title="By class and exam" subtitle="Questions, ready topics and notes." />
            {/* Mobile (< lg): compact 2-line rows separated by hairline dividers (no double card/padding). */}
            <ul className="divide-y divide-navy-100 border-t border-navy-100 lg:hidden">
              {ownersPager.items.map((o) => {
                const pct = o.topics ? Math.round((o.readyTopics / o.topics) * 100) : 0;
                return (
                  <li
                    key={o.name}
                    onClick={() => setOwner(o.name)}
                    className="cursor-pointer px-3 py-2.5 transition active:bg-surface"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-[13.5px] font-semibold text-navy-900">{o.name}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="h-1.5 w-16 rounded-full bg-navy-100">
                          <div className={cn("h-full rounded-full", pct === 100 ? "bg-success-500" : pct >= 50 ? "bg-warning-500" : "bg-danger-500")} style={{ width: `${Math.max(pct, 3)}%` }} />
                        </div>
                        <span className="text-xs font-medium tabular-nums text-navy-600">
                          {o.readyTopics}/{o.topics}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-navy-500">
                      <span className="tabular-nums">
                        {o.questions.toLocaleString("en-IN")} Q
                        {o.questionsNeeded > 0 && <span className="ml-1.5 font-semibold text-danger-700">· {o.questionsNeeded.toLocaleString("en-IN")} needed</span>}
                      </span>
                      {o.notes ? (
                        <span className="font-semibold text-success-700">{o.notes} notes</span>
                      ) : mayNotes ? (
                        <Link href="/dashboard/notes" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-semibold text-danger-700 hover:underline">
                          <BookOpenText className="h-3.5 w-3.5" /> Not added
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-danger-700">
                          <BookOpenText className="h-3.5 w-3.5" /> Not added
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-navy-100 bg-surface text-left text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                    <th className="px-5 py-2.5">Class / exam</th>
                    <th className="px-2 py-2.5">Topics ready</th>
                    <th className="px-2 py-2.5 text-right">Questions</th>
                    <th className="px-2 py-2.5 text-right">Still needed</th>
                    <th className="px-5 py-2.5 text-right">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {ownersPager.items.map((o) => {
                    const pct = o.topics ? Math.round((o.readyTopics / o.topics) * 100) : 0;
                    return (
                      <tr key={o.name} className="cursor-pointer hover:bg-surface" onClick={() => setOwner(o.name)}>
                        <td className="px-5 py-2.5 font-semibold text-navy-900">{o.name}</td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-28 rounded-full bg-navy-100">
                              <div className={cn("h-full rounded-full", pct === 100 ? "bg-success-500" : pct >= 50 ? "bg-warning-500" : "bg-danger-500")} style={{ width: `${Math.max(pct, 3)}%` }} />
                            </div>
                            <span className="tabular-nums text-navy-600">
                              {o.readyTopics}/{o.topics}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{o.questions.toLocaleString("en-IN")}</td>
                        <td className={cn("px-2 py-2.5 text-right font-semibold tabular-nums", o.questionsNeeded ? "text-danger-700" : "text-success-700")}>{o.questionsNeeded ? o.questionsNeeded.toLocaleString("en-IN") : "—"}</td>
                        <td className="px-5 py-2.5 text-right">
                          {o.notes ? (
                            <span className="font-semibold text-success-700">{o.notes}</span>
                          ) : mayNotes ? (
                            <Link href="/dashboard/notes" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs font-semibold text-danger-700 hover:underline">
                              <BookOpenText className="h-3.5 w-3.5" /> Not added
                            </Link>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger-700">
                              <BookOpenText className="h-3.5 w-3.5" /> Not added
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={ownersPager.page}
              pageSize={ownersPager.pageSize}
              total={ownersPager.total}
              onPageChange={ownersPager.setPage}
            />
          </Card>

          <Card>
            <div className="flex flex-col gap-2.5 border-b border-navy-100 px-3 py-2.5 sm:px-5 sm:py-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <h3 className="font-display text-[15px] font-semibold leading-5 text-navy-900">Topics</h3>
                <p className="mt-0.5 truncate text-[12.5px] text-navy-400">Fewest questions first.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SelectMenu
                  size="sm"
                  align="right"
                  value={owner}
                  onChange={setOwner}
                  ariaLabel="Class or exam"
                  className="min-w-0 flex-1 sm:w-52 sm:flex-none"
                  options={[
                    { value: "all", label: "All classes & exams" },
                    ...data.owners.map((o) => ({ value: o.name, label: o.name })),
                  ]}
                />
                <label className="flex shrink-0 items-center gap-2 text-xs font-medium text-navy-600 sm:text-sm">
                  <input type="checkbox" checked={onlyShort} onChange={(e) => setOnlyShort(e.target.checked)} className="h-4 w-4 rounded border-navy-300" /> Only short
                </label>
              </div>
            </div>
            {/* Mobile (< lg): compact 2-line rows separated by hairline dividers. */}
            <ul className="divide-y divide-navy-100 lg:hidden">
              {topicsPager.items.map((r) => (
                <li key={r.topicId} className="px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 leading-tight">
                      <p className="truncate text-[13.5px] font-medium text-navy-900">{r.topic}</p>
                      <p className="mt-0.5 truncate text-xs text-navy-500">
                        {r.owner} · {r.subject}
                      </p>
                    </div>
                    <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", tone(r.total, data.target))}>
                      {r.total}/{data.target}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11.5px] text-navy-500 tabular-nums">
                    <span>E {r.easy} · M {r.medium} · H {r.hard}</span>
                    <span className={cn("font-semibold", r.missing ? "text-danger-700" : "text-success-700")}>
                      {r.missing ? `+${r.missing} needed` : "Ready"}
                    </span>
                  </div>
                </li>
              ))}
              {!rows.length && (
                <li className="px-3 py-8 text-center text-sm text-navy-500">
                  Nothing here. Every topic in this view has enough questions.
                </li>
              )}
            </ul>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead className="border-b border-navy-100 bg-surface">
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                    <th className="px-4 py-2.5">Topic</th>
                    <th className="px-2 py-2.5 text-right">Easy</th>
                    <th className="px-2 py-2.5 text-right">Medium</th>
                    <th className="px-2 py-2.5 text-right">Hard</th>
                    <th className="px-2 py-2.5">Total / {data.target}</th>
                    <th className="px-4 py-2.5 text-right">Add</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {topicsPager.items.map((r) => (
                    <tr key={r.topicId} className="hover:bg-surface/70">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-navy-900">{r.topic}</p>
                        <p className="text-xs text-navy-500">
                          {r.owner} · {r.subject}
                        </p>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-navy-600">{r.easy}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-navy-600">{r.medium}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-navy-600">{r.hard}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 rounded-full bg-navy-100">
                            <div className={cn("h-full rounded-full", bar(r.total, data.target))} style={{ width: `${Math.min(100, Math.max(3, (r.total / data.target) * 100))}%` }} />
                          </div>
                          <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", tone(r.total, data.target))}>{r.total}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-danger-700">{r.missing ? `+${r.missing}` : <span className="text-success-700">Ready</span>}</td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-navy-500">
                        Nothing here. Every topic in this view has enough questions.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={topicsPager.page}
              pageSize={topicsPager.pageSize}
              total={topicsPager.total}
              onPageChange={topicsPager.setPage}
              onPageSizeChange={topicsPager.setPageSize}
              pageSizeOptions={[20, 50, 100]}
            />
          </Card>
        </div>
      )}
    </RequirePermission>
  );
}
