"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Inbox, MessageSquarePlus, Plus } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useSite } from "@/contexts/SiteContext";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { supportService, TICKET_STATUS, type NewTicket, type SupportTicket } from "@/services/support.service";
import { CONTACT_TOPICS, type ContactTopic } from "@/services/contact.service";
import { ApiError } from "@/types/api";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Field, inputClass } from "@/components/common/Input";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { TicketConversation } from "@/components/support/TicketConversation";
import { formatDate, formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const TOPIC = Object.fromEntries(CONTACT_TOPICS.map((t) => [t.value, t.label])) as Record<string, string>;

/** Raise a new ticket: what it is about, a short subject and the problem. */
function NewTicketForm({ onCreated, onCancel }: { onCreated: (t: SupportTicket) => void; onCancel?: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<NewTicket>({ category: "technical", subject: "", message: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof NewTicket, string>>>({});
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof NewTicket>(k: K, v: NewTicket[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const invalid = {
      subject: form.subject.trim().length < 5 ? "Write a short subject (at least 5 characters)." : undefined,
      message: form.message.trim().length < 10 ? "Describe your problem in a little more detail (at least 10 characters)." : undefined,
    };
    setErrors(invalid);
    if (invalid.subject || invalid.message) return;
    setSaving(true);
    try {
      const t = await supportService.create({ ...form, subject: form.subject.trim(), message: form.message.trim() });
      toast.success("Ticket raised", `#${t.number} — our team will reply here.`);
      onCreated(t);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.errors).length) {
        setErrors({ category: err.field("category"), subject: err.field("subject"), message: err.field("message") });
      } else {
        toast.error("Couldn't raise the ticket", err instanceof ApiError && err.status === 429 ? "Too many tickets. Please try again later." : err instanceof Error ? err.message : undefined);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="p-5 sm:p-6">
      <h2 className="font-display text-lg font-bold text-navy-900">Raise a ticket</h2>
      <p className="mt-1 text-sm text-navy-500">Tell us about any problem — a test, a payment, a question or your account. The reply comes right here.</p>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-medium text-navy-700">What is it about? *</legend>
        {/* Phones: two equal chips per row (an odd last one takes the row). */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {CONTACT_TOPICS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => set("category", t.value as ContactTopic)}
              aria-pressed={form.category === t.value}
              className={cn(
                "min-w-0 rounded-xl border px-3 py-2 text-[13px] font-semibold leading-snug transition sm:px-3.5 sm:text-sm",
                form.category === t.value ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-700 hover:border-navy-300 hover:bg-navy-50",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        {errors.category && <p className="mt-1.5 text-[13px] text-danger-600">{errors.category}</p>}
      </fieldset>

      <div className="mt-5">
        <Field label="Subject *" value={form.subject} maxLength={150} onChange={(e) => set("subject", e.target.value)} error={errors.subject} placeholder="e.g. My test result is not showing" />
      </div>

      <div className="mt-5">
        <label htmlFor="ticket-message" className="mb-1.5 block text-sm font-medium text-navy-700">
          Describe the problem *
        </label>
        <textarea
          id="ticket-message"
          rows={6}
          maxLength={5000}
          value={form.message}
          onChange={(e) => set("message", e.target.value)}
          aria-invalid={!!errors.message || undefined}
          placeholder="What happened, on which page or test, and what you expected…"
          className={cn(inputClass, "h-auto resize-y py-3", errors.message ? "border-danger-500/70 focus:border-danger-500 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100")}
        />
        <div className="mt-1.5 flex justify-between gap-3 text-[13px]">
          <span className="text-danger-600">{errors.message}</span>
          <span className="shrink-0 text-navy-400">{form.message.length}/5000</span>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={saving} leftIcon={<MessageSquarePlus className="h-4 w-4" />}>
          Raise ticket
        </Button>
      </div>
    </form>
  );
}

function Messages() {
  const router = useRouter();
  const params = useSearchParams();
  const { href } = useSite();
  const toast = useToast();
  const confirm = useConfirm();
  const list = useAsync(() => supportService.list(), []);
  const [selectedId, setSelectedId] = useState<string | null>(params.get("ticket"));
  const [composing, setComposing] = useState(false);
  const detail = useAsync(() => (selectedId ? supportService.get(selectedId) : Promise.resolve(null)), [selectedId]);

  const tickets = list.data ?? [];
  // Open the first ticket on large screens when none is chosen; with no tickets, show the form.
  useEffect(() => {
    if (!list.data || selectedId || composing) return;
    if (!list.data.length) setComposing(true);
    else if (window.matchMedia("(min-width: 1024px)").matches) setSelectedId(list.data[0].id);
  }, [list.data, selectedId, composing]);

  const open = (id: string) => {
    setComposing(false);
    setSelectedId(id);
    router.replace(`${href("/messages")}?ticket=${id}`, { scroll: false });
  };

  const upsert = (t: SupportTicket) => {
    list.setData([t, ...tickets.filter((x) => x.id !== t.id)]);
    detail.setData(t);
  };

  const closeTicket = async (t: SupportTicket) => {
    if (!(await confirm({ title: "Mark this ticket as solved?", message: "It moves to Closed. You can still write again later if the problem comes back.", confirmLabel: "Mark solved" }))) return;
    try {
      upsert(await supportService.close(t.id));
      toast.success("Ticket closed");
    } catch (e) {
      toast.error("Couldn't close the ticket", e instanceof Error ? e.message : undefined);
    }
  };

  const t = detail.data;
  const showPanel = composing || !!selectedId;

  return (
    <>
      <PageHeader
        title="Messages"
        description="Raise a ticket for any problem and read our team's replies here."
      />

      {list.loading && !list.data ? (
        <CardSkeleton lines={5} />
      ) : list.error ? (
        <ErrorState message={list.error.message} onRetry={list.reload} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          {/* Ticket list */}
          <aside className={cn("overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card no-hover", showPanel && "max-lg:hidden")}>
            <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
              <p className="text-sm font-semibold text-navy-900">
                Your tickets <span className="ml-1 text-xs font-normal text-navy-400">{tickets.length}</span>
              </p>
              {/* A new ticket starts from here (no big button in the page header). */}
              {tickets.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setComposing(true);
                    setSelectedId(null);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold text-royal-700 transition hover:bg-royal-50"
                >
                  <Plus className="h-4 w-4" /> New
                </button>
              )}
            </div>
            {tickets.length === 0 ? (
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="No tickets yet" description="Raise one whenever something isn't working." className="m-3" />
            ) : (
              <ul className="max-h-[65vh] divide-y divide-navy-100 overflow-y-auto">
                {tickets.map((x) => {
                  const st = TICKET_STATUS[x.status];
                  const active = x.id === selectedId && !composing;
                  return (
                    <li key={x.id}>
                      <button
                        type="button"
                        onClick={() => open(x.id)}
                        className={cn("block w-full px-4 py-3 text-left transition", active ? "bg-royal-50/70" : "hover:bg-surface")}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-navy-400">#{x.number}</span>
                          <span className="text-[11px] text-navy-400">{formatRelative(x.lastActivityAt)}</span>
                        </div>
                        <p className={cn("mt-0.5 truncate text-sm text-navy-900", x.status === "answered" ? "font-bold" : "font-semibold")}>{x.subject}</p>
                        {x.preview && <p className="mt-0.5 line-clamp-1 text-xs text-navy-500">{x.lastFromStaff ? "Support team: " : "You: "}{x.preview}</p>}
                        <div className="mt-1.5">
                          <Badge tone={st.tone}>{st.studentLabel}</Badge>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Selected ticket / new ticket */}
          <section className={cn("flex min-w-0 flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card no-hover", !showPanel && "max-lg:hidden")}>
            {tickets.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setComposing(false);
                  setSelectedId(null);
                }}
                className="flex items-center gap-1.5 border-b border-navy-100 px-4 py-2.5 text-sm font-semibold text-navy-600 hover:text-navy-900 lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" /> All tickets
              </button>
            )}
            {composing ? (
              <NewTicketForm
                onCancel={tickets.length ? () => setComposing(false) : undefined}
                onCreated={(created) => {
                  list.setData([created, ...tickets]);
                  setComposing(false);
                  open(created.id);
                  detail.setData(created);
                }}
              />
            ) : !selectedId ? (
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="Choose a ticket" description="Pick a ticket on the left to read the conversation." className="m-6" />
            ) : detail.loading && !t ? (
              <CardSkeleton lines={5} className="border-0 shadow-none" />
            ) : detail.error || !t ? (
              <ErrorState message={detail.error?.message ?? "Couldn't load this ticket."} onRetry={detail.reload} />
            ) : (
              <>
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-navy-100 px-5 py-4 sm:px-6">
                  <div className="min-w-0">
                    <p className="text-xs text-navy-400">
                      #{t.number} · {TOPIC[t.category] ?? t.category} · Raised {formatDate(t.createdAt, { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                    <h2 className="mt-0.5 break-words font-display text-lg font-bold text-navy-900">{t.subject}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={TICKET_STATUS[t.status].tone}>{TICKET_STATUS[t.status].studentLabel}</Badge>
                    {t.status !== "closed" && (
                      <Button size="sm" variant="outline" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => void closeTicket(t)}>
                        Mark solved
                      </Button>
                    )}
                  </div>
                </header>
                <TicketConversation
                  ticket={t}
                  viewer="student"
                  placeholder="Write to the support team…"
                  note={t.status === "closed" ? "This ticket is closed. Writing again opens it for the team." : undefined}
                  onReply={async (body) => upsert(await supportService.reply(t.id, body))}
                />
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<CardSkeleton lines={5} />}>
      <Messages />
    </Suspense>
  );
}
