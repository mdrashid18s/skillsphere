"use client";

import { Suspense, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";

import Link from "next/link";
import { Check, ChevronRight, Clock, Eye, FileText, Globe, Inbox, MapPin, MessageCircle, RotateCcw, Save, Settings2, Trash2, UserRound, X } from "lucide-react";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { useAsync } from "@/hooks/useAsync";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { EmailField, Field, MobileField } from "@/components/common/Input";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { TicketConversation } from "@/components/support/TicketConversation";
import { QuickContact, WhatsAppIcon, prettyMobile, whatsappLink } from "@/components/support/ContactLinks";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { ApiError } from "@/types/api";
import { cleanMobile, emailError, mobileError } from "@/utils/validation";
import { adminContactService, CONTACT_TOPICS, type ContactDetails, type ContactMessageItem, type ContactStatus } from "@/services/contact.service";
import { adminSupportService, TICKET_STATUS, type SupportTicket, type TicketStatus } from "@/services/support.service";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

const TOPIC = Object.fromEntries(CONTACT_TOPICS.map((t) => [t.value, t.label])) as Record<string, string>;
const EMPTY: ContactDetails = { email: null, phone: null, whatsapp: null, address: null, hours: null };
type Source = "queries" | "inquiries";

const QUERY_TABS: { k: TicketStatus | "all"; label: string }[] = [
  { k: "all", label: "All" },
  { k: "open", label: "Waiting for reply" },
  { k: "answered", label: "Answered" },
  { k: "closed", label: "Closed" },
];
const INQUIRY_TABS: { k: ContactStatus | "all"; label: string }[] = [
  { k: "all", label: "All" },
  { k: "new", label: "New" },
  { k: "replied", label: "Replied" },
  { k: "closed", label: "Closed" },
];
const INQUIRY_STATUS: Record<ContactStatus, { label: string; tone: "warning" | "success" | "neutral" }> = {
  new: { label: "New", tone: "warning" },
  replied: { label: "Replied", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};

const when = (iso: string) => (
  <>
    <span className="block text-navy-700">{formatDate(iso, { day: "numeric", month: "short", year: "numeric" })}</span>
    <span className="block text-[11px] text-navy-400">{formatDate(iso, { hour: "numeric", minute: "2-digit" })}</span>
  </>
);

/** "Query" (a registered student's ticket) or "Inquiry" (Contact us from the website). */
function SourceBadge({ source }: { source: Source }) {
  return source === "queries" ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-royal-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-royal-700 ring-1 ring-inset ring-royal-200/70">
      <UserRound className="h-2.5 w-2.5" /> Query
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200/80">
      <Globe className="h-2.5 w-2.5" /> Inquiry
    </span>
  );
}

/** Small "label / value" cell of the detail grid. */
function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-navy-400">{label}</p>
      <div className="mt-0.5 break-words text-sm font-semibold text-navy-900">{children}</div>
    </div>
  );
}

/** Phone with a WhatsApp shortcut, then the email: the "Contact" column. */
function ContactCell({ phone, email, greeting }: { phone?: string | null; email?: string | null; greeting: string }) {
  return (
    <>
      {phone ? (
        <span className="flex items-center gap-1.5">
          <a href={`tel:+91${cleanMobile(phone)}`} onClick={(e) => e.stopPropagation()} className="text-xs font-semibold tabular-nums text-navy-800 hover:underline">
            {prettyMobile(phone)}
          </a>
          <a
            href={whatsappLink(phone, greeting)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Chat on WhatsApp"
            className="grid h-6 w-6 place-items-center rounded-md border border-[#C3EFD3] bg-[#E8F9EF] text-[#128C7E] hover:bg-[#d6f4e2]"
          >
            <WhatsAppIcon className="h-3.5 w-3.5" />
          </a>
        </span>
      ) : (
        <span className="text-xs text-navy-400">No phone</span>
      )}
      {email && (
        <a href={`mailto:${email}`} onClick={(e) => e.stopPropagation()} className="mt-0.5 block max-w-[220px] truncate text-xs text-navy-500 hover:underline">
          {email}
        </a>
      )}
    </>
  );
}

const th = "px-4 py-2.5 text-left";
const td = "px-4 py-3 align-top";

/* ------------------------------------------------------------------ Queries: registered students' tickets */

function QueriesPanel({ search, openId, onOpen }: { search: string; openId: string | null; onOpen: (id: string | null) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<TicketStatus | "all">("all");
  const list = useAsync(() => adminSupportService.list(status, search), [status, search]);
  const pager = usePagination(list.data?.items ?? [], 25);
  const detail = useAsync(() => (openId ? adminSupportService.get(openId) : Promise.resolve(null)), [openId]);
  const t = detail.data;

  const replace = (next: SupportTicket) => {
    detail.setData(next);
    list.reload();
  };

  const setTicketStatus = async (next: TicketStatus) => {
    if (!t) return;
    try {
      replace(await adminSupportService.setStatus(t.id, next));
      toast.success(next === "closed" ? "Query closed" : "Query opened again");
    } catch (e) {
      toast.error("Couldn't update the query", e instanceof Error ? e.message : undefined);
    }
  };

  const remove = async (x: SupportTicket) => {
    if (!(await confirm({ title: `Delete query #${x.number}?`, message: `${x.student?.name ?? "The student"}'s query and its whole conversation will be removed for good.`, confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await adminSupportService.remove(x.id);
      if (openId === x.id) onOpen(null);
      list.reload();
      toast.success("Query deleted");
    } catch (e) {
      toast.error("Couldn't delete", e instanceof Error ? e.message : undefined);
    }
  };

  const counts = list.data?.counts ?? {};
  const total = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);

  return (
    <>
      <StatusChips tabs={QUERY_TABS} value={status} onChange={setStatus} count={(k) => (k === "all" ? total : counts[k as TicketStatus])} />

      {list.loading && !list.data ? (
        <CardSkeleton label="Loading messages…" lines={6} />
      ) : list.error || !list.data ? (
        <ErrorState message={list.error?.message ?? "Couldn't load queries."} onRetry={list.reload} />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Inbox className="h-5 w-5" />} title={search ? "No queries match your search" : "No queries here"} description="When a registered student raises a ticket from their Messages page, it shows up here." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card no-hover">
          <div className="stack-table overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-100 bg-surface text-[11px] font-semibold uppercase tracking-wider text-navy-500">
                  <th className={th}>Student & type</th>
                  <th className={th}>Contact</th>
                  <th className={th}>Subject / message</th>
                  <th className={th}>Last update</th>
                  <th className={th}>Status</th>
                  <th className={cn(th, "text-right")}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {pager.items.map((x) => (
                  <tr key={x.id} onClick={() => onOpen(x.id)} className={cn("group cursor-pointer transition hover:bg-surface/70", x.status === "open" && "bg-amber-50/30")}>
                    <td className={td}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-navy-900 group-hover:text-royal-700">{x.student?.name ?? "Student"}</span>
                        <StudentIdBadge id={x.student?.code} />
                        <SourceBadge source="queries" />
                      </div>
                      <p className="mt-0.5 text-[11px] text-navy-400">#{x.number}</p>
                    </td>
                    <td className={td}>
                      <ContactCell phone={x.student?.mobile} email={x.student?.email} greeting={`Hello ${x.student?.name ?? ""}, this is the SkillSphere support team about your query #${x.number} (${x.subject}).`} />
                    </td>
                    <td className={cn(td, "max-w-[320px]")}>
                      <p className="truncate font-semibold text-navy-900" title={x.subject}>
                        {x.subject}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-navy-500">
                        {TOPIC[x.category] ?? x.category}
                        {x.preview ? ` · ${x.lastFromStaff ? "You: " : ""}${x.preview}` : ""}
                      </p>
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-xs")}>{when(x.lastActivityAt)}</td>
                    <td className={td}>
                      <Badge tone={TICKET_STATUS[x.status].tone}>{TICKET_STATUS[x.status].label}</Badge>
                    </td>
                    <td className={cn(td, "text-right")}>
                      <RowActions onView={() => onOpen(x.id)} onDelete={() => void remove(x)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} pageSizeOptions={[25, 50, 100]} />
        </div>
      )}

      {/* Query detail: the student, quick contact and the conversation with a reply box */}
      <Modal open={openId !== null} onClose={() => onOpen(null)} size="lg" title={t ? t.subject : "Query"} description={t ? `#${t.number} · ${TOPIC[t.category] ?? t.category} · Raised ${formatDate(t.createdAt, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}` : undefined}>
        {detail.loading && !t ? (
          <CardSkeleton label="Loading tickets…" lines={4} className="border-0 shadow-none" />
        ) : detail.error || !t ? (
          <ErrorState message={detail.error?.message ?? "Couldn't load this query."} onRetry={detail.reload} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source="queries" />
              <Badge tone={TICKET_STATUS[t.status].tone}>{TICKET_STATUS[t.status].label}</Badge>
              <div className="ml-auto flex flex-wrap gap-2">
                {t.status === "closed" ? (
                  <Button size="sm" variant="outline" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void setTicketStatus("open")}>
                    Open again
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" leftIcon={<X className="h-3.5 w-3.5" />} onClick={() => void setTicketStatus("closed")}>
                    Close query
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="text-danger-600 hover:bg-danger-50" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => void remove(t)}>
                  Delete
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-navy-100 bg-surface/60 p-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0 [&>*]:break-words">
                <Info label="Student">
                  {t.student?.id ? (
                    <Link href={`/dashboard/students/${t.student.id}`} className="inline-flex items-center gap-0.5 text-royal-700 hover:underline">
                      {t.student.name} <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    "—"
                  )}
                </Info>
                <Info label="Mobile">{t.student?.mobile ? prettyMobile(t.student.mobile) : "—"}</Info>
                <Info label="Email">{t.student?.email ?? "—"}</Info>
                <Info label="Topic">{TOPIC[t.category] ?? t.category}</Info>
              </div>
              <QuickContact
                className="mt-4"
                name={t.student?.name ?? "Student"}
                phone={t.student?.mobile}
                email={t.student?.email}
                greeting={`Hello ${t.student?.name ?? ""}, this is the SkillSphere support team about your query #${t.number} (${t.subject}).`}
                subject={`Re: ${t.subject} (#${t.number}) — SkillSphere`}
              />
            </div>

            <div className="-mx-6 border-y border-navy-100">
              <TicketConversation
                ticket={t}
                viewer="admin"
                placeholder={`Reply to ${t.student?.name ?? "the student"}… (they see it in Messages and under the bell)`}
                note={t.status === "closed" ? "This query is closed. Replying opens it again as Answered." : undefined}
                onReply={async (body) => {
                  replace(await adminSupportService.reply(t.id, body));
                  toast.success("Reply sent", "The student sees it in Messages.");
                }}
              />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ Inquiries: Contact us from the website (not logged in) */

function InquiriesPanel({ search, openId }: { search: string; openId?: string | null }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<ContactStatus | "all">("all");
  const list = useAsync(() => adminContactService.messages(status, search), [status, search]);
  const pager = usePagination(list.data?.items ?? [], 25);
  const [open, setOpen] = useState<ContactMessageItem | null>(null);

  // Opened from the dashboard (?inquiry=): show that inquiry once the list has it.
  const [linked, setLinked] = useState(openId ?? null);
  useEffect(() => {
    const hit = linked ? list.data?.items.find((m) => m.id === linked) : undefined;
    if (hit) {
      setOpen(hit);
      setLinked(null);
    }
  }, [linked, list.data]);

  const update = async (m: ContactMessageItem, next: ContactStatus) => {
    try {
      const saved = await adminContactService.setStatus(m.id, next);
      setOpen((o) => (o?.id === m.id ? saved : o));
      list.reload();
      toast.success(next === "replied" ? "Marked as replied" : next === "closed" ? "Inquiry closed" : "Moved back to new");
    } catch (e) {
      toast.error("Couldn't update the inquiry", e instanceof Error ? e.message : undefined);
    }
  };

  const remove = async (m: ContactMessageItem) => {
    if (!(await confirm({ title: "Delete this inquiry?", message: `The message from ${m.name} will be removed for good.`, confirmLabel: "Delete", tone: "danger" }))) return;
    try {
      await adminContactService.remove(m.id);
      setOpen(null);
      list.reload();
      toast.success("Inquiry deleted");
    } catch (e) {
      toast.error("Couldn't delete", e instanceof Error ? e.message : undefined);
    }
  };

  const counts = list.data?.counts ?? {};
  const total = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);
  const greeting = (m: ContactMessageItem) => `Hello ${m.name}, thank you for contacting SkillSphere about "${TOPIC[m.topic] ?? "your message"}".`;

  return (
    <>
      <StatusChips tabs={INQUIRY_TABS} value={status} onChange={setStatus} count={(k) => (k === "all" ? total : counts[k as ContactStatus])} />

      {list.loading && !list.data ? (
        <CardSkeleton label="Loading inquiries…" lines={6} />
      ) : list.error || !list.data ? (
        <ErrorState message={list.error?.message ?? "Couldn't load inquiries."} onRetry={list.reload} />
      ) : !list.data.items.length ? (
        <EmptyState icon={<Inbox className="h-5 w-5" />} title={search ? "No inquiries match your search" : "No inquiries here"} description="Messages sent from the website's Contact us page by visitors who are not logged in show up here." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card no-hover">
          <div className="stack-table overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-100 bg-surface text-[11px] font-semibold uppercase tracking-wider text-navy-500">
                  <th className={th}>Visitor & type</th>
                  <th className={th}>Contact</th>
                  <th className={th}>Topic / message</th>
                  <th className={th}>Submitted</th>
                  <th className={th}>Status</th>
                  <th className={cn(th, "text-right")}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {pager.items.map((m) => (
                  <tr key={m.id} onClick={() => setOpen(m)} className={cn("group cursor-pointer transition hover:bg-surface/70", m.status === "new" && "bg-amber-50/30")}>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-navy-900 group-hover:text-royal-700">{m.name}</span>
                        <SourceBadge source="inquiries" />
                      </div>
                      <p className="mt-0.5 text-[11px] text-navy-400">Contact us page</p>
                    </td>
                    <td className={td}>
                      <ContactCell phone={m.phone} email={m.email} greeting={greeting(m)} />
                    </td>
                    <td className={cn(td, "max-w-[320px]")}>
                      <p className="truncate font-semibold text-navy-900">{TOPIC[m.topic] ?? m.topic}</p>
                      <p className="mt-0.5 truncate text-xs text-navy-500" title={m.message}>
                        {m.message}
                      </p>
                    </td>
                    <td className={cn(td, "whitespace-nowrap text-xs")}>{when(m.createdAt)}</td>
                    <td className={td}>
                      <Badge tone={INQUIRY_STATUS[m.status].tone}>{INQUIRY_STATUS[m.status].label}</Badge>
                    </td>
                    <td className={cn(td, "text-right")}>
                      <RowActions onView={() => setOpen(m)} onDelete={() => void remove(m)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} pageSizeOptions={[25, 50, 100]} />
        </div>
      )}

      {/* Inquiry dossier: who, how to reach them, and what they wrote */}
      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        size="lg"
        title={open?.name ?? "Inquiry"}
        description={open ? `Submitted ${formatDate(open.createdAt, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}` : undefined}
        footer={
          open && (
            <>
              <Button variant="ghost" className="text-danger-600 hover:bg-danger-50 sm:mr-auto" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => void remove(open)}>
                Delete
              </Button>
              {open.status === "new" ? (
                <>
                  <Button variant="outline" leftIcon={<X className="h-4 w-4" />} onClick={() => void update(open, "closed")}>
                    Close
                  </Button>
                  <Button leftIcon={<Check className="h-4 w-4" />} onClick={() => void update(open, "replied")}>
                    Mark replied
                  </Button>
                </>
              ) : (
                <Button variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => void update(open, "new")}>
                  Move to new
                </Button>
              )}
            </>
          )
        }
      >
        {open && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source="inquiries" />
              <Badge tone={INQUIRY_STATUS[open.status].tone}>{INQUIRY_STATUS[open.status].label}</Badge>
            </div>
            <QuickContact name={open.name} phone={open.phone} email={open.email} greeting={greeting(open)} subject={`Re: ${TOPIC[open.topic] ?? "Your message"} — SkillSphere`} />
            <div className="rounded-2xl border border-navy-100 bg-surface/60 p-4">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-royal-700">Visitor & contact</p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0 [&>*]:break-words">
                <Info label="Full name">{open.name}</Info>
                <Info label="Phone / WhatsApp">{open.phone ? prettyMobile(open.phone) : "—"}</Info>
                <Info label="Email">{open.email}</Info>
                <Info label="Topic">{TOPIC[open.topic] ?? open.topic}</Info>
              </div>
            </div>
            <div className="rounded-2xl border border-navy-100 bg-surface/60 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-royal-700">
                <FileText className="h-3.5 w-3.5" /> Message
              </p>
              <p className="whitespace-pre-line break-words text-sm leading-relaxed text-navy-800">{open.message}</p>
            </div>
            <p className="text-xs text-navy-400">
              Source: website Contact us page{open.repliedAt ? ` · Marked replied ${formatDate(open.repliedAt, { day: "numeric", month: "short", year: "numeric" })}` : ""}
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ shared bits */

function StatusChips<K extends string>({ tabs, value, onChange, count }: { tabs: { k: K; label: string }[]; value: K; onChange: (k: K) => void; count: (k: K) => number | undefined }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1.5">
      {tabs.map((t) => {
        const n = count(t.k);
        return (
          <button
            key={t.k}
            type="button"
            onClick={() => onChange(t.k)}
            aria-pressed={value === t.k}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition",
              value === t.k ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-600 hover:border-navy-300 hover:text-navy-900",
            )}
          >
            {t.label}
            {n ? <span className={cn("rounded-md px-1.5 text-[11px] tabular-nums", value === t.k ? "bg-white/15" : "bg-navy-50 text-navy-700")}>{n}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function RowActions({ onView, onDelete }: { onView: () => void; onDelete: () => void }) {
  return (
    <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={onView} title="View details" className="grid h-8 w-8 place-items-center rounded-lg border border-navy-200 bg-white text-navy-600 hover:border-royal-300 hover:text-royal-700">
        <Eye className="h-4 w-4" />
      </button>
      <button type="button" onClick={onDelete} title="Delete" className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-danger-50 hover:text-danger-600">
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

/** What the public /contact page shows. Empty fields are hidden there. */
function ContactDetailsForm({ onSaved }: { onSaved: () => void }) {
  const toast = useToast();
  const { data, loading } = useAsync(() => adminContactService.details(), []);
  const [form, setForm] = useState<ContactDetails>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof ContactDetails, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Older saves may hold "+91 98765 43210": show just the 10 digits.
    if (data) setForm({ ...data, phone: data.phone ? cleanMobile(data.phone) : null, whatsapp: data.whatsapp ? cleanMobile(data.whatsapp) : null });
  }, [data]);

  const set = (k: keyof ContactDetails, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async (ev: FormEvent) => {
    ev.preventDefault();
    const invalid = { email: emailError(form.email ?? "", false), phone: mobileError(form.phone ?? "", false), whatsapp: mobileError(form.whatsapp ?? "", false) };
    setErrors(invalid);
    if (Object.values(invalid).some(Boolean)) return;
    setSaving(true);
    try {
      setForm(await adminContactService.saveDetails(form));
      toast.success("Contact details saved", "The Contact us page shows them now.");
      onSaved();
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        setErrors({ email: e.field("email"), phone: e.field("phone"), whatsapp: e.field("whatsapp"), address: e.field("address"), hours: e.field("hours") });
      } else toast.error("Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <CardSkeleton label="Loading conversation…" lines={4} className="border-0 shadow-none" />;
  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <EmailField label="Support email" required={false} value={form.email ?? ""} onValueChange={(v) => set("email", v)} error={errors.email} />
      <MobileField label="Phone" required={false} value={form.phone ?? ""} onValueChange={(v) => set("phone", v)} error={errors.phone} hint="10-digit Indian mobile number. Shown with +91." />
      <MobileField label="WhatsApp" required={false} value={form.whatsapp ?? ""} onValueChange={(v) => set("whatsapp", v)} error={errors.whatsapp} icon={<MessageCircle className="h-4 w-4" />} />
      <Field label="Hours" value={form.hours ?? ""} onChange={(e) => set("hours", e.target.value)} error={errors.hours} icon={<Clock className="h-4 w-4" />} placeholder="Mon–Sat, 10 am – 6 pm" />
      <Field label="Address" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} error={errors.address} icon={<MapPin className="h-4 w-4" />} />
      <Button type="submit" loading={saving} leftIcon={<Save className="h-4 w-4" />} className="w-full">
        Save details
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ page */

/**
 * Messages, in two parts: Queries (tickets raised by registered students, answered right here)
 * and Inquiries (Contact us messages from website visitors who are not logged in).
 */
function MessagesInbox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const source: Source = params.get("tab") === "inquiries" ? "inquiries" : "queries";
  const openTicket = params.get("ticket");
  const [q] = usePageSearch(source === "queries" ? "Search student, email, mobile, subject or #T-00012…" : "Search name, email, phone or message…");
  const [search, setSearch] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Counts for the two parts (waiting queries, new inquiries) — small, separate calls.
  const queryCounts = useAsync(() => adminSupportService.list("open"), [source]);
  const inquiryCounts = useAsync(() => adminContactService.messages("new"), [source]);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const go = (next: { tab?: Source; ticket?: string | null }) => {
    const qs = new URLSearchParams();
    const tab = next.tab ?? source;
    if (tab === "inquiries") qs.set("tab", "inquiries");
    const ticket = next.ticket === undefined ? openTicket : next.ticket;
    if (tab === "queries" && ticket) qs.set("ticket", ticket);
    router.replace(qs.size ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const waiting = queryCounts.data?.counts.open ?? 0;
  const fresh = inquiryCounts.data?.counts.new ?? 0;

  return (
    <RequirePermission perm="messages">
      <PageHeader
        title="Messages"
        description="Student queries and website inquiries."
        action={
          <Button variant="outline" leftIcon={<Settings2 className="h-4 w-4" />} onClick={() => setDetailsOpen(true)}>
            Contact page details
          </Button>
        }
      />

      {/* The two parts: always side-by-side on one row; description hidden on phones for a clean tab bar */}
      <div className="mb-3.5 grid grid-cols-2 gap-2 sm:mb-4 sm:gap-3">
        {(
          [
            { k: "queries", title: "Queries", sub: "Registered students' tickets", icon: UserRound, n: waiting, nLabel: "waiting" },
            { k: "inquiries", title: "Inquiries", sub: "Website Contact us (not logged in)", icon: Globe, n: fresh, nLabel: "new" },
          ] as const
        ).map((p) => {
          const on = source === p.k;
          return (
            <button
              key={p.k}
              type="button"
              onClick={() => go({ tab: p.k, ticket: null })}
              aria-pressed={on}
              className={cn(
                "flex min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-left transition sm:justify-start sm:gap-3.5 sm:rounded-2xl sm:p-4",
                on ? "border-navy-900 bg-navy-900 text-white shadow-soft" : "border-navy-100 bg-white text-navy-900 shadow-card hover:border-navy-300",
              )}
            >
              <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg sm:h-10 sm:w-10 sm:rounded-xl", on ? "bg-white/10 text-white" : "bg-royal-50 text-royal-700")}>
                <p.icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="min-w-0 sm:flex-1">
                <span className="block truncate font-display text-[13.5px] font-bold sm:text-[15px]">{p.title}</span>
                <span className={cn("hidden truncate text-xs sm:block", on ? "text-navy-300" : "text-navy-500")}>{p.sub}</span>
              </span>
              {p.n > 0 && (
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums sm:px-2.5 sm:py-1 sm:text-xs", on ? "bg-white text-navy-900" : "bg-amber-100 text-amber-800")}>
                  <span>{p.n}</span>
                  <span className="hidden sm:inline"> {p.nLabel}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {source === "queries" ? (
        <QueriesPanel
          search={search}
          openId={openTicket}
          onOpen={(id) => {
            go({ ticket: id });
            if (!id) queryCounts.reload();
          }}
        />
      ) : (
        <InquiriesPanel search={search} openId={params.get("inquiry")} />
      )}

      <Modal open={detailsOpen} onClose={() => setDetailsOpen(false)} title="Contact page details" description="Shown on the public Contact us page. Leave a field empty to hide it." size="md">
        <ContactDetailsForm onSaved={() => setDetailsOpen(false)} />
      </Modal>
    </RequirePermission>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<CardSkeleton label="Loading messages…" lines={6} />}>
      <MessagesInbox />
    </Suspense>
  );
}
