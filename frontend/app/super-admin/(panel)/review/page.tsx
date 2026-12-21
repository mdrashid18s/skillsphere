"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, CircleCheck, Clock, Inbox, Languages, Lock, Pencil, ShieldCheck, ShieldX, Trash2, Unlock, UserRound, XCircle } from "lucide-react";
import type { AdminQuestion } from "@/types/admin";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useSite } from "@/contexts/SiteContext";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { RequirePermission } from "@/components/admin/AdminShell";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge, DifficultyBadge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { PaginationBar } from "@/components/common/Pagination";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";
import { formatKeys, hasKey, optionKeysOf } from "@/utils/answerKeys";

type Tab = "pending" | "rejected" | "published";
const PER_PAGE = 20;

const TABS: { id: Tab; label: string; short: string; icon: typeof Clock }[] = [
  { id: "pending", label: "Waiting for review", short: "Waiting", icon: Clock },
  { id: "rejected", label: "Sent back", short: "Sent back", icon: ShieldX },
  { id: "published", label: "Published", short: "Published", icon: CircleCheck },
];

/** Quick reasons a reviewer can tap; the text can be edited before sending. */
const REASONS = [
  "The marked correct answer is wrong.",
  "More than one option is correct.",
  "The question is unclear or has spelling / grammar mistakes.",
  "The options have a mistake.",
  "The explanation is missing or wrong.",
  "Wrong subject or topic.",
  "The picture or formula is missing, unclear or wrong.",
  "This question is a duplicate.",
];

/**
 * Reviewer's desk: every question written or edited in the admin panel waits here. The reviewer reads
 * it as students will see it (with the answer and explanation) and publishes it — only then does it go
 * into tests — or does not publish it, giving the reason so the writer can fix it.
 */
export default function ReviewQuestionsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("pending");
  const [page, setPage] = useState(1);
  const [q] = usePageSearch("Search question text");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** The question open inside the list, under its card (null = all closed). */
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"publish" | "reject" | "delete" | null>(null);
  const confirm = useConfirm();
  const { href } = useSite();
  const { user } = useAuth();
  // What this member may do here (Team → access): Update = publish / not publish / correct; Delete = delete.
  const mayUpdate = can(user, "review.update");
  const mayDelete = can(user, "review.delete");
  // The super admin sees every reviewer's waiting questions, so each says whose it is.
  const isAdmin = user?.role === "super_admin";
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  /** Optional note with Publish (what was checked); kept in the Reviewer Log. */
  const [publishNote, setPublishNote] = useState("");
  useEffect(() => setPublishNote(""), [selectedId, tab]);

  // ?tab=rejected / published (links from the review dashboard) opens that list.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (wanted && TABS.some((x) => x.id === wanted)) setTab(wanted as Tab);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [tab, search]);

  const summary = useAsync(() => adminService.reviewSummary(), []);
  const list = useAsync(() => adminService.reviewQueue({ state: tab, page, search }), [tab, page, search]);
  const items = useMemo(() => list.data?.data ?? [], [list.data]);
  const selectedQ = items.find((x) => x.id === selectedId) ?? null;

  /** Removes the reviewed question from the list and moves on to the next one. */
  const done = (id: string) => {
    const i = items.findIndex((x) => x.id === id);
    const next = items[i + 1] ?? items[i - 1] ?? null;
    list.setData((prev) =>
      prev ? { ...prev, data: prev.data.filter((x) => x.id !== id), meta: { ...prev.meta, total: Math.max(0, prev.meta.total - 1) } } : { data: [], meta: { page: 1, perPage: PER_PAGE, total: 0 } },
    );
    setSelectedId(next?.id ?? null);
    // The next question opens in its place.
    setOpenId((cur) => (cur === id ? (next?.id ?? null) : cur));
    void summary.reload();
  };

  const publish = async (question: AdminQuestion) => {
    setBusy("publish");
    try {
      await adminService.publishQuestion(question.id, publishNote);
      setPublishNote("");
      toast.success("Published", "The question is live for students now.");
      done(question.id);
    } catch (e) {
      toast.error("Couldn’t publish", e instanceof Error ? e.message : undefined);
      void list.reload();
    } finally {
      setBusy(null);
    }
  };

  /** Delete (published or not) — only offered while it has not been used in a test; the server checks again. */
  const remove = async (question: AdminQuestion) => {
    const ok = await confirm({
      title: "Delete this question?",
      message: "It is removed from the question bank and never given in a test. This can’t be undone here.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    setBusy("delete");
    try {
      await adminService.reviewDeleteQuestion(question.id);
      toast.success("Question deleted");
      done(question.id);
    } catch (e) {
      toast.error("Couldn’t delete", e instanceof Error ? e.message : undefined);
      void list.reload();
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    // The question opened in the list.
    const selected = selectedQ;
    if (!selected) return;
    const text = reason.trim();
    if (text.length < 10) {
      setReasonError("Write why it is being sent back (at least 10 characters), so the writer knows what to fix.");
      return;
    }
    setBusy("reject");
    try {
      await adminService.rejectQuestion(selected.id, text);
      toast.success("Sent back", "The writer will see your reason and fix the question.");
      setRejecting(false);
      setReason("");
      done(selected.id);
    } catch (e) {
      setReasonError(e instanceof Error ? e.message : "Couldn’t save. Try again.");
    } finally {
      setBusy(null);
    }
  };

  /** The question as students see it, with its answer, explanation and the review actions. */
  const detail = (selected: AdminQuestion) => (
    <>
      {/* Edit / delete: only while the question has not been used in any test. */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 pb-2.5">
        {selected.usage?.locked ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-navy-600">
            <Lock className="h-3.5 w-3.5 text-navy-400" />
            Used in tests{selected.usage.attempts ? ` (given ${selected.usage.attempts.toLocaleString("en-IN")} times)` : ""} — can’t be edited or deleted
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-700">
            <Unlock className="h-3.5 w-3.5" /> Not used in any test yet — you can edit or delete it
          </span>
        )}
        <div className="flex gap-2">
          {selected.usage?.locked ? (
            <>
              <Button size="sm" variant="outline" leftIcon={<Pencil />} disabled title="Used in a test: it can’t be changed">
                Edit
              </Button>
              <Button size="sm" variant="outline" leftIcon={<Trash2 />} disabled title="Used in a test: it can’t be deleted">
                Delete
              </Button>
            </>
          ) : (
            <>
              {mayUpdate && (
                <ButtonLink size="sm" variant="outline" leftIcon={<Pencil />} href={`${href("/review")}/${selected.id}/edit`}>
                  Edit
                </ButtonLink>
              )}
              {mayDelete && (
                <Button size="sm" variant="outline" className="border-danger-500/40 text-danger-700 hover:bg-danger-50 hover:text-danger-800" leftIcon={<Trash2 />} disabled={!!busy} onClick={() => void remove(selected)}>
                  Delete
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge tone="accent">{selected.scope}</Badge>
        <span className="text-navy-500">
          {selected.subject} · {selected.topic}
        </span>
        <DifficultyBadge difficulty={selected.difficulty} />
        <Badge tone="neutral">{selected.marks} marks</Badge>
        {selected.source && selected.source !== "practice" && <Badge tone="violet">{selected.source.toUpperCase()}{selected.year ? ` ${selected.year}` : ""}</Badge>}
      </div>
      <p className="mt-2 text-xs text-navy-500">
        Written by <b className="text-navy-700">{selected.review?.author ?? "—"}</b>
        {selected.review?.submittedAt && <> · sent {formatRelative(selected.review.submittedAt)}</>}
        {isAdmin && tab === "pending" && (
          <>
            {" "}
            · with <b className="text-navy-700">{selected.review?.assignedTo ?? "no reviewer yet"}</b>
          </>
        )}
        {selected.review?.reviewedBy && tab !== "pending" && (
          <>
            {" "}
            · {tab === "published" ? "published" : "sent back"} by <b className="text-navy-700">{selected.review.reviewedBy}</b>
          </>
        )}
      </p>

      {tab === "rejected" && selected.review?.note && (
        <div className="mt-4 rounded-xl border border-danger-500/20 bg-danger-50 p-3 text-sm text-danger-700">
          <p className="font-semibold">Reason given</p>
          <p className="mt-0.5 whitespace-pre-line">{selected.review.note}</p>
        </div>
      )}

      <section className="mt-5">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Question</h2>
        <QuestionContent html={selected.textHtml} text={selected.text} className="text-[15px] leading-relaxed text-navy-900" />
        {selected.imageUrl && !selected.textHtml && (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded picture
          <img src={selected.imageUrl} alt="" className="mt-3 max-h-72 rounded-xl border border-navy-100" />
        )}
      </section>

      <section className="mt-5">
        <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-navy-400">
          Options
          {selected.multiple && <span className="rounded bg-primary-50 px-1.5 py-0.5 normal-case tracking-normal text-primary-800">Multiple correct · {formatKeys(selected.correctOption)}</span>}
        </h2>
        {/* Two options to a row from 640px (four options = two rows); one per row on phones. */}
        <ul className="grid gap-2 sm:grid-cols-2">
          {optionKeysOf(selected.options).map((k) => {
            const correct = hasKey(selected.correctOption, k);
            return (
              <li key={k} className={cn("flex items-start gap-3 rounded-xl border p-3", correct ? "border-success-500/40 bg-success-50" : "border-navy-100")}>
                <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm font-bold", correct ? "bg-success-600 text-white" : "bg-navy-100 text-navy-600")}>{k}</span>
                <div className="min-w-0 flex-1 pt-0.5 text-sm text-navy-800">
                  {/* "Correct answer" shares the text's line (wrapping under it when narrow), so a picture keeps the full width. */}
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <QuestionContent html={selected.optionsHtml?.[k]} text={selected.options[k]} className="min-w-0" />
                    {correct && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-success-700">
                        <CheckCircle2 className="h-4 w-4" /> Correct answer
                      </span>
                    )}
                  </div>
                  {selected.optionImages?.[k] && !selected.optionsHtml?.[k] && (
                    // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded picture
                    <img src={selected.optionImages[k]!} alt="" className="mt-2 max-h-40 rounded-lg border border-navy-100" />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-5">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Explanation</h2>
        {selected.explanation || selected.explanationHtml ? (
          <QuestionContent html={selected.explanationHtml} text={selected.explanation} className="rounded-xl bg-navy-50/70 p-3 text-sm leading-relaxed text-navy-800" />
        ) : (
          <p className="text-sm italic text-navy-400">No explanation written.</p>
        )}
      </section>

      {selected.textHi && (
        <section className="mt-5 rounded-xl border border-navy-100 p-4">
          <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-400">
            <Languages className="h-3.5 w-3.5" /> Hindi
          </h2>
          <p className="whitespace-pre-line text-[15px] text-navy-900">{selected.textHi}</p>
          <ul className="mt-2 grid gap-1 text-sm text-navy-700 sm:grid-cols-2">
            {optionKeysOf(selected.options).map((k) => (
              <li key={k}>
                <b>{k})</b> {selected.optionsHi?.[k] || "—"}
              </li>
            ))}
          </ul>
          {selected.explanationHi && <p className="mt-2 whitespace-pre-line text-sm text-navy-600">{selected.explanationHi}</p>}
        </section>
      )}

      {tab === "pending" && mayUpdate && (
        <div className="sticky bottom-0 -mx-3.5 -mb-3.5 mt-4 flex flex-col-reverse gap-2 border-t border-navy-100 bg-white/95 px-3.5 py-2.5 backdrop-blur sm:-mx-5 sm:-mb-5 sm:flex-row sm:items-center sm:justify-end sm:px-5 sm:py-3">
          <input
            value={publishNote}
            onChange={(e) => setPublishNote(e.target.value)}
            maxLength={1000}
            disabled={!!busy}
            aria-label="Note with publish (optional)"
            placeholder="Note with publish (optional) — e.g. checked the answer"
            title="Saved in the Reviewer Log with this publish"
            className="h-9 min-w-0 flex-1 rounded-xl border border-navy-200 px-3 text-sm text-navy-900 outline-none transition focus:border-royal-400 focus:ring-2 focus:ring-royal-500/20 sm:max-w-sm"
          />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button size="sm" variant="outline" className="border-danger-500/40 text-danger-700 hover:bg-danger-50 hover:text-danger-800" leftIcon={<XCircle />} disabled={!!busy} onClick={() => (setRejecting(true), setReason(""), setReasonError(null))}>
              Send back
            </Button>
            <Button size="sm" variant="success" leftIcon={<ShieldCheck />} loading={busy === "publish"} disabled={!!busy} onClick={() => void publish(selected)}>
              Publish
            </Button>
          </div>
        </div>
      )}
    </>
  );

  const counts: Record<Tab, number | undefined> = { pending: summary.data?.pending, rejected: summary.data?.rejected, published: undefined };

  return (
    <RequirePermission perm="review">
      <PageHeader
        title="Review questions"
        description="Publish each question or send it back."
        action={
          summary.data && (
            <div className="flex flex-wrap gap-2">
              <Badge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
                {summary.data.pending} waiting
              </Badge>
              <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                {summary.data.publishedToday} published today
              </Badge>
            </div>
          )
        }
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {/* Phones: the three tabs share the row equally (no icons) so none is cut off. */}
        <div role="tablist" aria-label="Review lists" className="grid w-full grid-cols-3 gap-1 rounded-xl border border-navy-200 bg-navy-50/60 p-1 sm:inline-flex sm:w-auto sm:max-w-full sm:overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => (setTab(t.id), setSelectedId(null), setOpenId(null))}
              className={cn("inline-flex h-8 min-w-0 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 text-xs font-semibold transition sm:h-9 sm:gap-2 sm:px-3 sm:text-sm", tab === t.id ? "bg-navy-900 text-white shadow-sm" : "text-navy-500 hover:text-navy-800")}
            >
              <t.icon className="h-4 w-4 max-sm:hidden" />
              <span className="sm:hidden">{t.short}</span>
              <span className="hidden sm:inline">{t.label}</span>
              {counts[t.id] !== undefined && <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums sm:text-xs", tab === t.id ? "bg-white/20 text-white" : "bg-white text-navy-500")}>{counts[t.id]}</span>}
            </button>
          ))}
        </div>
      </div>

      {list.loading && !list.data ? (
        <CardSkeleton label="Loading questions…" lines={6} />
      ) : list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : !items.length ? (
        <Card>
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title={tab === "pending" ? "Nothing to review" : tab === "rejected" ? "No questions sent back" : "Nothing published yet"}
            description={tab === "pending" ? "New and edited questions will appear here for you to check." : undefined}
            className="py-10"
          />
        </Card>
      ) : (
        <div>
          {/* Each question in its own card; it opens under its row, at every width. */}
          <div>
            <ul className="space-y-2">
              {items.map((x) => (
                <li key={x.id} className="overflow-hidden rounded-xl border border-navy-100 bg-white shadow-card">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(x.id);
                      setOpenId((cur) => (cur === x.id ? null : x.id));
                    }}
                    aria-expanded={openId === x.id}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-navy-50/60 sm:px-4 sm:py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13.5px] font-medium leading-snug text-navy-900 sm:text-sm">{x.text || "(picture question)"}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-navy-500 sm:text-xs">
                        {x.scope} · {x.subject} · {x.topic}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-navy-400 sm:text-xs">
                        <UserRound className="h-3 w-3" /> {x.review?.author ?? "—"}
                        {tab === "pending" && x.review?.submittedAt && <> · {formatRelative(x.review.submittedAt)}</>}
                        {tab !== "pending" && x.review?.reviewedAt && <> · {formatRelative(x.review.reviewedAt)}</>}
                      </p>
                    </div>
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-navy-400 transition-transform", openId === x.id && "rotate-180")} aria-hidden />
                  </button>
                  {openId === x.id && <div className="border-t border-navy-100 p-3.5 sm:p-5">{detail(x)}</div>}
                </li>
              ))}
            </ul>
            <PaginationBar
              page={page}
              pageSize={PER_PAGE}
              total={list.data?.meta.total ?? 0}
              onPageChange={setPage}
              loading={list.loading}
              className="mt-2 rounded-xl border border-navy-100 bg-white shadow-card"
            />
          </div>
        </div>
      )}

      <Modal
        open={rejecting}
        onClose={() => !busy && setRejecting(false)}
        locked={busy === "reject"}
        title="Send this question back?"
        description="Tell the writer what is wrong. They see this reason, fix the question and send it again."
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(false)} disabled={busy === "reject"}>
              Cancel
            </Button>
            <Button variant="danger" leftIcon={<XCircle />} loading={busy === "reject"} onClick={() => void reject()}>
              Send back
            </Button>
          </>
        }
      >
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Common reasons</p>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => (setReason((prev) => (prev.includes(r) ? prev : prev ? `${prev.trimEnd()} ${r}` : r)), setReasonError(null))}
              className="rounded-full border border-navy-200 bg-white px-2.5 py-1 text-xs font-medium text-navy-700 transition hover:border-danger-500/40 hover:bg-danger-50 hover:text-danger-700"
            >
              {r}
            </button>
          ))}
        </div>
        <label htmlFor="reject-reason" className="mb-1.5 block text-sm font-medium text-navy-700">
          Reason <span className="text-danger-600">*</span>
        </label>
        <textarea
          id="reject-reason"
          data-autofocus
          rows={4}
          maxLength={1000}
          value={reason}
          onChange={(e) => (setReason(e.target.value), setReasonError(null))}
          placeholder="e.g. Option C is also correct because… Please fix the options."
          aria-invalid={!!reasonError}
          aria-describedby="reject-reason-help"
          className={cn("w-full rounded-xl border px-3 py-2.5 text-sm text-navy-900 outline-none transition focus:ring-2", reasonError ? "border-danger-500 focus:ring-danger-500/30" : "border-navy-200 focus:border-royal-400 focus:ring-royal-500/20")}
        />
        <p id="reject-reason-help" className={cn("mt-1.5 flex justify-between text-xs", reasonError ? "text-danger-600" : "text-navy-400")}>
          <span>{reasonError ?? "At least 10 characters."}</span>
          <span className="tabular-nums text-navy-400">{reason.length}/1000</span>
        </p>
      </Modal>
    </RequirePermission>
  );
}
