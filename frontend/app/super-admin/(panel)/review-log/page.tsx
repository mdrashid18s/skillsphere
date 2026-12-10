"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, CircleCheck, History, Pencil, ShieldX, Trash2 } from "lucide-react";
import type { ReviewLogAction, ReviewLogChange, ReviewLogEntry, ReviewLogValue } from "@/types/admin";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { dateTime } from "@/components/admin/TestLogParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { PaginationBar } from "@/components/common/Pagination";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const PER_PAGE = 20;

const ACTIONS: { id: ReviewLogAction; label: string; verb: string; icon: typeof History; tone: "success" | "danger" | "info" | "neutral"; chip: string }[] = [
  { id: "published", label: "Published", verb: "published", icon: CircleCheck, tone: "success", chip: "bg-success-50 text-success-700" },
  { id: "rejected", label: "Not published", verb: "did not publish", icon: ShieldX, tone: "danger", chip: "bg-danger-50 text-danger-700" },
  { id: "edited", label: "Updated", verb: "updated", icon: Pencil, tone: "info", chip: "bg-info-50 text-info-700" },
  { id: "deleted", label: "Deleted", verb: "deleted", icon: Trash2, tone: "neutral", chip: "bg-navy-100 text-navy-700" },
];
const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.id, a])) as Record<ReviewLogAction, (typeof ACTIONS)[number]>;

/**
 * Admin → Logs → Reviewer Log: everything reviewers did, latest first — which question they published
 * (with their note), did not publish (with the reason), updated (every changed field, before → after)
 * or deleted (the question as it was). ?reviewer=ID / ?question=ID open it filtered.
 */
export default function ReviewLogPage() {
  const [reviewerId, setReviewerId] = useState("");
  const [questionId, setQuestionId] = useState("");
  const [action, setAction] = useState<ReviewLogAction | "">("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setReviewerId(sp.get("reviewer") ?? "");
    setQuestionId(sp.get("question") ?? "");
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [reviewerId, questionId, action, search]);

  const log = useAsync(() => adminService.reviewLog({ page, reviewerId, questionId, action, search }), [page, reviewerId, questionId, action, search]);
  const meta = log.data?.meta;
  const counts = meta?.counts ?? {};
  const all = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);

  return (
    <RequirePermission perm="review_log">
      <PageHeader
        title="Reviewer log"
        description="What each reviewer did: which questions they published or did not publish (with the reason), and exactly what they changed in a question — before and after."
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="w-full lg:w-80">
              <SearchInput value={q} onChange={setQ} placeholder="Search question text" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {questionId && (
                <button type="button" onClick={() => setQuestionId("")} className="rounded-full bg-royal-50 px-3 py-1 text-xs font-semibold text-royal-700 hover:bg-royal-100">
                  Question #{questionId} ✕
                </button>
              )}
              <select value={reviewerId} onChange={(e) => setReviewerId(e.target.value)} className={selectSm} aria-label="Reviewer">
                <option value="">All reviewers</option>
                {meta?.reviewers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div role="tablist" aria-label="What was done" className="flex flex-wrap gap-1">
            {[{ id: "" as const, label: "Everything", n: all }, ...ACTIONS.map((a) => ({ id: a.id, label: a.label, n: counts[a.id] ?? 0 }))].map((t) => (
              <button
                key={t.id || "all"}
                role="tab"
                aria-selected={action === t.id}
                onClick={() => setAction(t.id)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition",
                  action === t.id ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-navy-50",
                )}
              >
                {t.label}
                {meta && <span className={cn("rounded-full px-1.5 text-xs tabular-nums", action === t.id ? "bg-white/20" : "bg-navy-100 text-navy-600")}>{t.n.toLocaleString("en-IN")}</span>}
              </button>
            ))}
          </div>
        </div>

        {log.loading && !log.data ? (
          <CardSkeleton lines={8} className="border-0 shadow-none" />
        ) : log.error ? (
          <div className="p-4">
            <ErrorState message={log.error.message} onRetry={log.reload} />
          </div>
        ) : !log.data?.data.length ? (
          <EmptyState icon={<History className="h-5 w-5" />} title="Nothing in the log yet" description="Every publish, not-publish, update and delete by a reviewer shows up here." className="m-4" />
        ) : (
          <ul className="divide-y divide-navy-100">
            {log.data.data.map((e) => (
              <LogRow key={e.id} entry={e} />
            ))}
          </ul>
        )}

        <PaginationBar page={page} pageSize={PER_PAGE} total={meta?.total ?? 0} onPageChange={setPage} loading={log.loading} className="border-t border-navy-100" />
      </Card>
    </RequirePermission>
  );
}

function LogRow({ entry: e }: { entry: ReviewLogEntry }) {
  const { href } = useSite();
  const { user } = useAuth();
  const a = ACTION[e.action] ?? ACTION.edited;
  const changes = e.changes ?? [];
  const [open, setOpen] = useState(false);
  const qn = e.question;
  // The reviewer's editor (any status), or the writer's, whichever this member may open.
  const questionHref = !qn || qn.deleted ? null : can(user, "review") ? `${href("/review")}/${qn.id}/edit` : can(user, "questions") ? `${href("/questions")}/${qn.id}/edit` : null;

  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3">
        <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", a.chip)}>
          <a.icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-navy-700">
            <span className="inline-flex items-center gap-1.5 font-semibold text-navy-900">
              <Avatar name={e.reviewer?.name ?? "?"} size="sm" />
              {e.reviewer?.name ?? "Removed member"}
            </span>
            <span>{a.verb}</span>
            <Badge tone={a.tone}>{a.label}</Badge>
            <span className="text-xs text-navy-400" title={dateTime(e.createdAt)}>
              {dateTime(e.createdAt)} · {formatRelative(e.createdAt)}
            </span>
          </p>

          {qn ? (
            <div className="mt-2 rounded-xl border border-navy-100 bg-surface/60 px-3 py-2">
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-navy-500">
                <span className="font-semibold text-navy-700">#{qn.id}</span>
                {[qn.course, qn.subject, qn.topic].filter(Boolean).join(" · ")}
                {qn.deleted && <Badge tone="neutral">Deleted</Badge>}
              </p>
              <p className="mt-0.5 line-clamp-2 text-sm text-navy-900">{qn.text || "(picture question)"}</p>
              {questionHref && (
                <Link href={questionHref} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-royal-700 hover:text-royal-900">
                  Open question <ArrowRight className="h-3 w-3" />
                </Link>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs italic text-navy-400">The question no longer exists.</p>
          )}

          {e.reason && (
            <div className={cn("mt-2 rounded-xl border px-3 py-2 text-sm", e.action === "rejected" ? "border-danger-500/20 bg-danger-50 text-danger-800" : "border-success-500/20 bg-success-50 text-success-800")}>
              <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{e.action === "rejected" ? "Reason it was not published" : "Reviewer’s note"}</p>
              <p className="mt-0.5 whitespace-pre-line">{e.reason}</p>
            </div>
          )}

          {(e.action === "edited" || e.action === "deleted") &&
            (e.changes === null ? (
              <p className="mt-2 text-xs italic text-navy-400">Details were not recorded for this entry (it is older than the change log).</p>
            ) : (
              <div className="mt-2">
                <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-royal-700 hover:bg-royal-50">
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
                  {e.action === "deleted" ? "Show the question as it was" : `What changed (${changes.length} ${changes.length === 1 ? "field" : "fields"})`}
                </button>
                {!open && e.action === "edited" && <span className="ml-1 text-xs text-navy-500">{changes.map((c) => c.label).join(", ")}</span>}
                {open && <ChangesTable changes={changes} deleted={e.action === "deleted"} />}
              </div>
            ))}
        </div>
      </div>
    </li>
  );
}

function ChangesTable({ changes, deleted }: { changes: ReviewLogChange[]; deleted: boolean }) {
  return (
    <div className="stack-table mt-2 overflow-x-auto rounded-xl border border-navy-100">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-navy-100 bg-surface text-left text-xs font-semibold uppercase tracking-wider text-navy-400">
            <th className="w-40 px-3 py-2">Field</th>
            <th className="px-3 py-2">{deleted ? "Value" : "Before"}</th>
            {!deleted && <th className="px-3 py-2">After</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-navy-100 align-top">
          {changes.map((c) => (
            <tr key={c.field}>
              <td className="px-3 py-2 font-medium text-navy-700">{c.label}</td>
              <td className={cn("px-3 py-2", !deleted && "bg-danger-50/50 text-danger-900")}>
                <Value v={c.before} />
              </td>
              {!deleted && (
                <td className="bg-success-50/50 px-3 py-2 text-success-900">
                  <Value v={c.after} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Value({ v }: { v: ReviewLogValue }) {
  if (v === null || v === "") return <span className="italic text-navy-400">empty</span>;
  if (typeof v === "string") return <span className="whitespace-pre-line">{v}</span>;
  return <QuestionContent html={v.html} text={v.text} compact className="text-sm leading-relaxed" />;
}
