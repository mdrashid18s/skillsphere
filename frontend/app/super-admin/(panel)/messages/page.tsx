"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Clock, Inbox, Mail, MapPin, MessageCircle, Phone, Reply, RotateCcw, Save, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { EmailField, Field, MobileField } from "@/components/common/Input";
import { cleanMobile, emailError, mobileError } from "@/utils/validation";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/types/api";
import { adminContactService, CONTACT_TOPICS, type ContactDetails, type ContactMessageItem, type ContactStatus } from "@/services/contact.service";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

const TABS = [
  { k: "new", label: "New" },
  { k: "replied", label: "Replied" },
  { k: "closed", label: "Closed" },
  { k: "all", label: "All" },
] as const;
const TOPIC = Object.fromEntries(CONTACT_TOPICS.map((t) => [t.value, t.label])) as Record<string, string>;
const EMPTY: ContactDetails = { email: null, phone: null, whatsapp: null, address: null, hours: null };

/** What the public /contact page shows. Empty fields are hidden there. */
function ContactDetailsCard() {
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
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        setErrors({ email: e.field("email"), phone: e.field("phone"), whatsapp: e.field("whatsapp"), address: e.field("address"), hours: e.field("hours") });
      } else toast.error("Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="rounded-3xl border border-navy-100 bg-white p-5 shadow-card no-hover sm:p-6">
      <h2 className="font-display text-base font-bold text-navy-900">Contact page details</h2>
      <p className="mt-1 text-sm text-navy-500">Shown on the public Contact us page. Leave a field empty to hide it.</p>
      {loading ? (
        <CardSkeleton lines={4} />
      ) : (
        <div className="mt-5 space-y-4">
          <EmailField label="Support email" required={false} value={form.email ?? ""} onValueChange={(v) => set("email", v)} error={errors.email} />
          <MobileField label="Phone" required={false} value={form.phone ?? ""} onValueChange={(v) => set("phone", v)} error={errors.phone} hint="10-digit Indian mobile number. Shown with +91." />
          <MobileField label="WhatsApp" required={false} value={form.whatsapp ?? ""} onValueChange={(v) => set("whatsapp", v)} error={errors.whatsapp} icon={<MessageCircle className="h-4 w-4" />} />
          <Field label="Hours" value={form.hours ?? ""} onChange={(e) => set("hours", e.target.value)} error={errors.hours} icon={<Clock className="h-4 w-4" />} placeholder="Mon–Sat, 10 am – 6 pm" />
          <Field label="Address" value={form.address ?? ""} onChange={(e) => set("address", e.target.value)} error={errors.address} icon={<MapPin className="h-4 w-4" />} />
          <Button type="submit" loading={saving} leftIcon={<Save className="h-4 w-4" />} className="w-full">
            Save details
          </Button>
        </div>
      )}
    </form>
  );
}

/** Contact us messages: read, reply by email, mark replied or close. */
export default function MessagesPage() {
  const toast = useToast();
  const [status, setStatus] = useState<(typeof TABS)[number]["k"]>("new");
  const { data, loading, error, reload, setData } = useAsync(() => adminContactService.messages(status), [status]);
  const pager = usePagination(data?.items ?? [], 10);

  const update = async (m: ContactMessageItem, next: ContactStatus) => {
    try {
      const saved = await adminContactService.setStatus(m.id, next);
      if (data) {
        const counts = { ...data.counts, [m.status]: Math.max(0, (data.counts[m.status] ?? 1) - 1), [next]: (data.counts[next] ?? 0) + 1 };
        setData({ counts, items: data.items.filter((x) => status === "all" || x.id !== m.id).map((x) => (x.id === m.id ? saved : x)) });
      }
      toast.success(next === "replied" ? "Marked as replied" : next === "closed" ? "Message closed" : "Moved back to new");
    } catch (e) {
      toast.error("Couldn't update the message", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <RequirePermission perm="students.manage">
      <PageHeader title="Messages" description="Messages sent from the Contact us page." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <div className="mb-5 inline-flex rounded-xl border border-navy-100 bg-white p-1">
            {TABS.map((t) => (
              <button key={t.k} onClick={() => setStatus(t.k)} className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold", status === t.k ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}>
                {t.label}
                {t.k !== "all" && data?.counts[t.k] ? <span className="ml-1.5 opacity-70">{data.counts[t.k]}</span> : null}
              </button>
            ))}
          </div>

          {loading && !data ? (
            <CardSkeleton lines={6} />
          ) : error || !data ? (
            <ErrorState message={error?.message ?? "Couldn't load messages."} onRetry={reload} />
          ) : !data.items.length ? (
            <EmptyState icon={<Inbox className="h-5 w-5" />} title={status === "new" ? "No new messages" : "Nothing here"} description="Messages from the Contact us page will appear here." />
          ) : (
            <div className="space-y-3">
              {pager.items.map((m) => (
                <article key={m.id} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card no-hover">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
                    <Badge tone={m.topic === "payment" ? "warning" : m.topic === "technical" ? "danger" : "neutral"}>{TOPIC[m.topic] ?? m.topic}</Badge>
                    <span className="font-semibold text-navy-800">{m.name}</span>
                    {m.studentId && <span className="rounded-full bg-accent-50 px-2 py-0.5 font-semibold text-royal-700">Student</span>}
                    <span>· {formatDate(m.createdAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                    {m.status !== "new" && (
                      <Badge tone={m.status === "replied" ? "success" : "neutral"} className="ml-auto">
                        {m.status === "replied" ? "Replied" : "Closed"}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-line break-words text-sm text-navy-800">{m.message}</p>
                  <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" /> {m.email}
                    </span>
                    {m.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" /> {m.phone}
                      </span>
                    )}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a
                      href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${TOPIC[m.topic] ?? "Your message"} — SkillSphere`)}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-navy-200 px-3.5 text-sm font-semibold text-navy-800 hover:border-navy-400"
                    >
                      <Reply className="h-4 w-4" /> Reply by email
                    </a>
                    {m.status === "new" ? (
                      <>
                        <Button size="sm" leftIcon={<Check className="h-4 w-4" />} onClick={() => void update(m, "replied")}>
                          Mark replied
                        </Button>
                        <Button size="sm" variant="ghost" leftIcon={<X className="h-4 w-4" />} onClick={() => void update(m, "closed")}>
                          Close
                        </Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => void update(m, "new")}>
                        Move to new
                      </Button>
                    )}
                  </div>
                </article>
              ))}
              <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
                <PaginationBar
                  page={pager.page}
                  pageSize={pager.pageSize}
                  total={pager.total}
                  onPageChange={pager.setPage}
                  onPageSizeChange={pager.setPageSize}
                  pageSizeOptions={[10, 25, 50]}
                  className="border-t-0"
                />
              </div>
            </div>
          )}
        </div>
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <ContactDetailsCard />
        </aside>
      </div>
    </RequirePermission>
  );
}
