"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero } from "@/components/landing/TestsPageParts";
import { EmailField, MobileField, NameField, inputClass } from "@/components/common/Input";
import { cleanEmail, cleanMobile, cleanName, emailError, mobileError, nameError } from "@/utils/validation";
import { Button, ButtonLink } from "@/components/common/Button";
import { Captcha, type CaptchaHandle } from "@/components/common/Captcha";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/types/api";
import { CONTACT_TOPICS, contactService, type ContactForm, type ContactTopic } from "@/services/contact.service";
import { cn } from "@/utils/cn";
import { WhatsAppIcon, intlMobile, prettyMobile } from "@/components/support/ContactLinks";

type Errors = Partial<Record<keyof ContactForm, string>>;

/** Brand colours for the icon tile (the tile fills with `solid` on hover). */
const BRAND = {
  email: { "--tone-solid": "#EA4335", "--tone-bg": "#FDECEA", "--tone-fg": "#C5221F", "--tone-ring": "#F8D3CF" },
  whatsapp: { "--tone-solid": "#25D366", "--tone-bg": "#E8F9EF", "--tone-fg": "#128C7E", "--tone-ring": "#C3EFD3" },
} as Record<string, CSSProperties>;

function DetailRow({ icon, label, brand, children }: { icon: ReactNode; label: string; brand?: keyof typeof BRAND; children: ReactNode }) {
  return (
    <li className="flex gap-3" style={brand ? BRAND[brand] : undefined}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">{label}</p>
        <div className="mt-0.5 text-sm font-medium [overflow-wrap:anywhere] text-navy-900">{children}</div>
      </div>
    </li>
  );
}

const intl = intlMobile;
const pretty = prettyMobile;

/** /contact — the details the super admin set, and a message form that emails the team. */
export default function ContactPage() {
  const { user } = useAuth();
  const toast = useToast();
  const details = useAsync(() => contactService.details(), []);
  const [form, setForm] = useState<ContactForm>({ name: "", email: "", phone: "", topic: "general", message: "", website: "", captchaToken: "", captcha: "" });
  const captchaRef = useRef<CaptchaHandle>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  // A logged-in student's message becomes a ticket in their Messages.
  const [ticketId, setTicketId] = useState<string | null>(null);

  // Signed-in students don't retype their name and email.
  useEffect(() => {
    if (user) setForm((f) => ({ ...f, name: f.name || cleanName(user.name), email: f.email || cleanEmail(user.email), phone: f.phone || cleanMobile(user.mobile ?? "") }));
  }, [user]);

  const set = <K extends keyof ContactForm>(k: K, v: ContactForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    e.name = nameError(form.name);
    e.email = emailError(form.email);
    e.phone = mobileError(form.phone ?? "", false);
    if (form.message.trim().length < 10) e.message = "Please write a little more so we can help (at least 10 characters).";
    if (!form.captcha || form.captcha.length < 4) e.captcha = "Type the code shown in the picture.";
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setSending(true);
    try {
      const res = await contactService.send({ ...form, name: form.name.trim(), email: form.email.trim(), phone: form.phone?.trim() || undefined, message: form.message.trim() });
      setTicketId(res.ticketId ?? null);
      setSent(true);
      captchaRef.current?.refresh();
    } catch (err) {
      // A checked code can't be used again: always show a new picture after a failed send.
      captchaRef.current?.refresh();
      if (err instanceof ApiError && Object.keys(err.errors).length) {
        setErrors({
          name: err.field("name"),
          email: err.field("email"),
          phone: err.field("phone"),
          topic: err.field("topic"),
          message: err.field("message"),
          captcha: err.field("captcha") ?? err.field("captchaToken"),
        });
      } else {
        toast.error("Couldn't send your message", err instanceof ApiError && err.status === 429 ? "Too many messages. Please try again in a minute." : err instanceof Error ? err.message : undefined);
      }
    } finally {
      setSending(false);
    }
  };

  const d = details.data;
  const hasDetails = !!d && Object.values(d).some(Boolean);

  return (
    <>
      <Navbar />
      <main id="main">
        <PageHero
          crumbs={[{ label: "Home", href: "/" }, { label: "Contact us" }]}
          eyebrow="We’re here to help"
          title="Contact us"
          description="Questions about tests, payments or your account? Send us a message and the SkillSphere team will reply by email."
        />

        <section className="container grid grid-cols-1 gap-8 py-12 lg:grid-cols-[minmax(0,360px)_1fr] lg:py-16">
          {/* Contact details */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-card no-hover">
              <h2 className="font-display text-lg font-bold text-navy-900">Reach us directly</h2>
              {details.loading ? (
                <div className="mt-5 space-y-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-10 animate-pulse rounded-xl bg-navy-50" />
                  ))}
                </div>
              ) : hasDetails && d ? (
                <ul className="mt-5 space-y-4">
                  {d.email && (
                    <DetailRow icon={<Mail className="h-4 w-4" />} label="Email" brand="email">
                      <a href={`mailto:${d.email}`} className="hover:underline">
                        {d.email}
                      </a>
                    </DetailRow>
                  )}
                  {d.phone && (
                    <DetailRow icon={<Phone className="h-4 w-4" />} label="Phone">
                      <a href={`tel:+${intl(d.phone)}`} className="hover:underline">
                        {pretty(d.phone)}
                      </a>
                    </DetailRow>
                  )}
                  {d.whatsapp && (
                    <DetailRow icon={<WhatsAppIcon className="h-[18px] w-[18px]" />} label="WhatsApp" brand="whatsapp">
                      <a href={`https://wa.me/${intl(d.whatsapp)}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {pretty(d.whatsapp)}
                      </a>
                    </DetailRow>
                  )}
                  {d.hours && (
                    <DetailRow icon={<Clock className="h-4 w-4" />} label="Hours">
                      {d.hours}
                    </DetailRow>
                  )}
                  {d.address && (
                    <DetailRow icon={<MapPin className="h-4 w-4" />} label="Address">
                      <span className="whitespace-pre-line">{d.address}</span>
                    </DetailRow>
                  )}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-navy-500">The quickest way to reach us is the form. Every message goes straight to our team.</p>
              )}
            </div>
          </aside>

          {/* Message form */}
          <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-card no-hover sm:p-8">
            {sent ? (
              <div className="flex flex-col items-center py-10 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-success-50 text-success-600">
                  <CheckCircle2 className="h-7 w-7" />
                </span>
                <h2 className="mt-4 font-display text-xl font-bold text-navy-900">Message sent</h2>
                <p className="mt-2 max-w-sm text-sm text-navy-600">
                  {ticketId ? (
                    <>Thanks, {form.name.split(" ")[0]}. Your message is saved in <b className="text-navy-900">Messages</b> — our team’s reply will appear there.</>
                  ) : (
                    <>
                      Thanks, {form.name.split(" ")[0]}. We’ve got your message and will reply to <b className="text-navy-900">{form.email}</b>.
                    </>
                  )}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {ticketId ? (
                    <ButtonLink href={`/messages?ticket=${ticketId}`}>Open Messages</ButtonLink>
                  ) : (
                    <ButtonLink href={user ? "/dashboard" : "/"}>{user ? "Back to dashboard" : "Back to home"}</ButtonLink>
                  )}
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSent(false);
                      setForm((f) => ({ ...f, message: "", topic: "general" }));
                    }}
                  >
                    Send another message
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2 className="font-display text-lg font-bold text-navy-900">Send us a message</h2>
                <p className="mt-1 text-sm text-navy-500">Fields marked * are required.</p>

                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <NameField label="Your name *" value={form.name} onValueChange={(v) => set("name", v)} error={errors.name} placeholder="e.g. Aarav Sharma" />
                  <EmailField label="Email *" value={form.email} onValueChange={(v) => set("email", v)} error={errors.email} placeholder="you@example.com" />
                  <MobileField label="Mobile number (optional)" required={false} value={form.phone ?? ""} onValueChange={(v) => set("phone", v)} error={errors.phone} />
                  <div>
                    <label htmlFor="contact-topic" className="mb-1.5 block text-sm font-medium text-navy-700">
                      Topic *
                    </label>
                    <select id="contact-topic" value={form.topic} onChange={(e) => set("topic", e.target.value as ContactTopic)} className={cn(inputClass, "border-navy-200 focus:border-primary-400 focus:ring-primary-100")}>
                      {CONTACT_TOPICS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    {errors.topic && <p className="mt-1.5 text-[13px] text-danger-600">{errors.topic}</p>}
                  </div>
                </div>

                <div className="mt-5">
                  <label htmlFor="contact-message" className="mb-1.5 block text-sm font-medium text-navy-700">
                    Message *
                  </label>
                  <textarea
                    id="contact-message"
                    rows={6}
                    maxLength={3000}
                    value={form.message}
                    onChange={(e) => set("message", e.target.value)}
                    aria-invalid={!!errors.message || undefined}
                    placeholder="Tell us what you need help with…"
                    className={cn(inputClass, "h-auto resize-y py-3", errors.message ? "border-danger-500/70 focus:border-danger-500 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100")}
                  />
                  <div className="mt-1.5 flex justify-between gap-3 text-[13px]">
                    <span className="text-danger-600">{errors.message}</span>
                    <span className="shrink-0 text-navy-400">{form.message.length}/3000</span>
                  </div>
                </div>

                {/* Honeypot: hidden from people, bots fill it in. */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={form.website} onChange={(e) => set("website", e.target.value)} />

                <div className="mt-6 flex flex-col gap-4 border-t border-navy-100 pt-6 sm:flex-row sm:items-end sm:justify-between">
                  <Captcha ref={captchaRef} value={form.captcha ?? ""} onChange={(v) => set("captcha", v)} onToken={(t) => setForm((f) => ({ ...f, captchaToken: t }))} error={errors.captcha} />
                  <Button type="submit" variant="accent" size="lg" className="w-full shrink-0 sm:w-auto" loading={sending} leftIcon={<Send className="h-4 w-4" />}>
                    Send message
                  </Button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
