"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, CircleCheck, History, Pencil, ShieldX, Trash2 } from "lucide-react";
import type { ReviewLogAction, ReviewLogChange, ReviewLogEntry, ReviewLogValue } from "@/types/admin";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { RequirePermission } from "@/components/admin/AdminShell";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { dateTime } from "@/components/admin/TestLogParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { PaginationBar } from "@/components/common/Pagination";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const PER_PAGE = 20;

const ACTIONS: { id: ReviewLogAction; label: string; verb: string; icon: typeof History; tone: "success" | "danger" | "info" | "neutral"; chip: string }[] = [
  { id: "published", label: "Published", verb: "published", icon: CircleCheck, tone: "success", chip: "bg-success-50 text-success-700" },
  { id: "rejected", label: "Sent back", verb: "sent back", icon: ShieldX, tone: "danger", chip: "bg-danger-50 text-danger-700" },
  { id: "edited", label: "Updated", verb: "updated", icon: Pencil, tone: "info", chip: "bg-info-50 text-info-700" },
  { id: "deleted", label: "Deleted", verb: "deleted", icon: Trash2, tone: "neutral", chip: "bg-navy-100 text-navy-700" },
];
const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.id, a])) as Record<ReviewLogAction, (typeof ACTIONS)[number]>;

/**
 * Admin → Logs → Reviewer Log: compact overview per action; clicking any row opens a modal
 * with the full question context, reviewer note/reason, and before → after field changes.
 */
export default function ReviewLogPage() {
  const [reviewerId, setReviewerId] = useState("");
  const [questionId, setQuestionId] = useState("");
  const [action, setAction] = useState<ReviewLogAction | "">("");
  const [selected, setSelected] = useState<ReviewLogEntry | null>(null);
  const [q] = usePageSearch("Search question text");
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
        description="What each reviewer published or changed."
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 p-2.5 sm:px-4 sm:py-3">
          {/* One line at every width. Phones: all five fit side by side (count on top, short word below). */}
          <div role="tablist" aria-label="What was done" className="flex w-full min-w-0 justify-between gap-0.5 overflow-x-auto [scrollbar-width:none] sm:w-auto sm:justify-start sm:gap-1 [&::-webkit-scrollbar]:hidden">
            {[
              { id: "" as const, label: "Everything", short: "All", n: all },
              ...ACTIONS.map((a) => ({ id: a.id, label: a.label, short: a.id === "rejected" ? "Unpublished" : a.label, n: counts[a.id] ?? 0 })),
            ].map((t) => (
              <button
                key={t.id || "all"}
                role="tab"
                aria-selected={action === t.id}
                onClick={() => setAction(t.id)}
                className={cn(
                  "flex shrink-0 flex-col items-center justify-center whitespace-nowrap rounded-lg px-1.5 py-1 text-[10.5px] font-semibold leading-tight transition min-[400px]:px-2.5 min-[400px]:text-[11px]",
                  "sm:h-8 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-0 sm:text-sm",
                  action === t.id ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-navy-50",
                )}
              >
                <span className="sm:hidden">{t.short}</span>
                <span className="hidden sm:inline">{t.label}</span>
                {meta && (
                  <span
                    className={cn(
                      "order-first text-[13px] font-bold tabular-nums sm:order-none sm:rounded-full sm:px-1.5 sm:text-xs sm:font-semibold",
                      action === t.id ? "sm:bg-white/20" : "text-navy-900 sm:bg-navy-100 sm:text-navy-600",
                    )}
                  >
                    {t.n.toLocaleString("en-IN")}
                  </span>
                )}
              </button>
            ))}
          </div>
          {questionId && (
            <button type="button" onClick={() => setQuestionId("")} className="rounded-full bg-royal-50 px-3 py-1 text-xs font-semibold text-royal-700 hover:bg-royal-100">
              Question #{questionId} ✕
            </button>
          )}
        </div>

        {log.loading && !log.data ? (
          <CardSkeleton label="Loading log…" lines={8} className="border-0 shadow-none" />
        ) : log.error ? (
          <div className="p-4">
            <ErrorState message={log.error.message} onRetry={log.reload} />
          </div>
        ) : !log.data?.data.length ? (
          <EmptyState icon={<History className="h-5 w-5" />} title="Nothing in the log yet" description="Every publish, not-publish, update and delete by a reviewer shows up here." className="m-4" />
        ) : (
          <ul className="divide-y divide-navy-100">
            {log.data.data.map((e) => (
              <LogRow key={e.id} entry={e} onOpen={() => setSelected(e)} />
            ))}
          </ul>
        )}

        <PaginationBar page={page} pageSize={PER_PAGE} total={meta?.total ?? 0} onPageChange={setPage} loading={log.loading} className="border-t border-navy-100" />
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.reviewer?.name ?? "Removed member"} ${ (ACTION[selected.action] ?? ACTION.edited).verb }` : ""}
        description={selected ? `${dateTime(selected.createdAt)} · ${formatRelative(selected.createdAt)}` : undefined}
        size="lg"
      >
        {selected && <LogDetail entry={selected} />}
      </Modal>
    </RequirePermission>
  );
}

function LogRow({ entry: e, onOpen }: { entry: ReviewLogEntry; onOpen: () => void }) {
  const a = ACTION[e.action] ?? ACTION.edited;
  const qn = e.question;
  const reviewer = e.reviewer?.name ?? "Removed member";

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-surface/70 active:bg-primary-50/60 sm:gap-3 sm:px-5 sm:py-3"
      >
        <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg sm:h-8 sm:w-8", a.chip)}>
          <a.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13.5px] font-semibold text-navy-900 group-hover:text-royal-700 sm:text-sm">
            {qn ? qn.text || "(picture question)" : "Deleted question"}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-navy-500">
            <span className="font-medium text-navy-700">{reviewer}</span>
            <span>·</span>
            <span>{formatRelative(e.createdAt)}</span>
            {qn?.subject && (
              <>
                <span className="hidden sm:inline">·</span>
                <span className="hidden truncate sm:inline">{qn.subject}</span>
              </>
            )}
          </p>
        </div>
        <Badge tone={a.tone}>{a.label}</Badge>
        <ChevronRight className="h-4 w-4 shrink-0 text-navy-300 group-hover:text-royal-600" aria-hidden />
      </button>
    </li>
  );
}

function LogDetail({ entry: e }: { entry: ReviewLogEntry }) {
  const { href } = useSite();
  const { user } = useAuth();
  const a = ACTION[e.action] ?? ACTION.edited;
  const changes = e.changes ?? [];
  const qn = e.question;
  // The reviewer's editor (any status), or the writer's, whichever this member may open.
  const questionHref = !qn || qn.deleted ? null : can(user, "review") ? `${href("/review")}/${qn.id}/edit` : can(user, "questions") ? `${href("/questions")}/${qn.id}/edit` : null;

  return (
    <div className="space-y-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Avatar name={e.reviewer?.name ?? "?"} size="sm" />
          <span className="text-sm font-semibold text-navy-900">{e.reviewer?.name ?? "Removed member"}</span>
          <span className="text-sm text-navy-600">{a.verb}</span>
        </div>
        <Badge tone={a.tone}>{a.label}</Badge>
      </div>

      {qn ? (
        <div className="rounded-xl border border-navy-100 bg-surface/60 px-3.5 py-3">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-navy-500">
            {[qn.course, qn.subject, qn.topic].filter(Boolean).join(" · ")}
            {qn.deleted && <Badge tone="neutral">Deleted</Badge>}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-navy-900">{qn.text || "(picture question)"}</p>
          {questionHref && (
            <Link href={questionHref} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-royal-700 hover:text-royal-900">
              Open question <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      ) : (
        <p className="text-xs italic text-navy-400">The question no longer exists.</p>
      )}

      {e.reason && (
        <div className={cn("rounded-xl border px-3.5 py-2.5 text-sm", e.action === "rejected" ? "border-danger-500/20 bg-danger-50 text-danger-800" : "border-success-500/20 bg-success-50 text-success-800")}>
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{e.action === "rejected" ? "Reason it was sent back" : "Reviewer’s note"}</p>
          <p className="mt-0.5 whitespace-pre-line">{e.reason}</p>
        </div>
      )}

      {(e.action === "edited" || e.action === "deleted") &&
        (e.changes === null ? (
          <p className="text-xs italic text-navy-400">Details were not recorded for this entry (it is older than the change log).</p>
        ) : (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-navy-500">
              {e.action === "deleted" ? "Question as it was" : `What changed (${changes.length} ${changes.length === 1 ? "field" : "fields"})`}
            </p>
            <ChangesTable changes={changes} deleted={e.action === "deleted"} />
          </div>
        ))}
    </div>
  );
}

function ChangesTable({ changes, deleted }: { changes: ReviewLogChange[]; deleted: boolean }) {
  return (
    <div className="stack-table overflow-x-auto rounded-xl border border-navy-100">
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
