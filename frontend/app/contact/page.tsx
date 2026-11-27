"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone, Send, User as UserIcon } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero } from "@/components/landing/TestsPageParts";
import { Field, inputClass } from "@/components/common/Input";
import { Button, ButtonLink } from "@/components/common/Button";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/types/api";
import { CONTACT_TOPICS, contactService, type ContactForm, type ContactTopic } from "@/services/contact.service";
import { cn } from "@/utils/cn";

type Errors = Partial<Record<keyof ContactForm, string>>;

function DetailRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">{label}</p>
        <div className="mt-0.5 break-words text-sm font-medium text-navy-900">{children}</div>
      </div>
    </li>
  );
}

const digits = (n: string) => n.replace(/[^\d+]/g, "");

/** /contact — the details the super admin set, and a message form that emails the team. */
export default function ContactPage() {
  const { user } = useAuth();
  const toast = useToast();
  const details = useAsync(() => contactService.details(), []);
  const [form, setForm] = useState<ContactForm>({ name: "", email: "", phone: "", topic: "general", message: "", website: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  // Signed-in students don't retype their name and email.
  useEffect(() => {
    if (user) setForm((f) => ({ ...f, name: f.name || user.name, email: f.email || user.email, phone: f.phone || user.mobile || "" }));
  }, [user]);

  const set = <K extends keyof ContactForm>(k: K, v: ContactForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (form.name.trim().length < 2) e.name = "Please enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "Enter a valid email so we can reply.";
    if (form.phone && !/^[0-9+\-\s]{7,20}$/.test(form.phone.trim())) e.phone = "Enter a valid phone number.";
    if (form.message.trim().length < 10) e.message = "Please write a little more so we can help (at least 10 characters).";
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    setSending(true);
    try {
      await contactService.send({ ...form, name: form.name.trim(), email: form.email.trim(), phone: form.phone?.trim() || undefined, message: form.message.trim() });
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.errors).length) {
        setErrors({ name: err.field("name"), email: err.field("email"), phone: err.field("phone"), topic: err.field("topic"), message: err.field("message") });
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

        <section className="container grid gap-8 py-12 lg:grid-cols-[minmax(0,360px)_1fr] lg:py-16">
          {/* Contact details */}
          <aside className="space-y-4">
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
                    <DetailRow icon={<Mail className="h-4 w-4" />} label="Email">
                      <a href={`mailto:${d.email}`} className="hover:underline">
                        {d.email}
                      </a>
                    </DetailRow>
                  )}
                  {d.phone && (
                    <DetailRow icon={<Phone className="h-4 w-4" />} label="Phone">
                      <a href={`tel:${digits(d.phone)}`} className="hover:underline">
                        {d.phone}
                      </a>
                    </DetailRow>
                  )}
                  {d.whatsapp && (
                    <DetailRow icon={<MessageCircle className="h-4 w-4" />} label="WhatsApp">
                      <a href={`https://wa.me/${digits(d.whatsapp).replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {d.whatsapp}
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
            <div className="rounded-3xl border border-accent-200 bg-accent-50/50 p-6">
              <p className="font-display text-sm font-bold text-navy-900">Paid but your package isn’t active?</p>
              <p className="mt-1 text-sm text-navy-600">Choose “Payment or package” and add the plan name and how you paid. It helps us sort it out faster.</p>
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
                  Thanks, {form.name.split(" ")[0]}. We’ve got your message and will reply to <b className="text-navy-900">{form.email}</b>.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <ButtonLink href={user ? "/dashboard" : "/"}>{user ? "Back to dashboard" : "Back to home"}</ButtonLink>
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
                  <Field label="Your name *" value={form.name} onChange={(e) => set("name", e.target.value)} error={errors.name} icon={<UserIcon className="h-4 w-4" />} autoComplete="name" maxLength={120} />
                  <Field label="Email *" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} error={errors.email} icon={<Mail className="h-4 w-4" />} autoComplete="email" maxLength={191} />
                  <Field label="Phone (optional)" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} icon={<Phone className="h-4 w-4" />} autoComplete="tel" maxLength={20} />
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

                <Button type="submit" variant="accent" size="lg" className="mt-6 w-full sm:w-auto" loading={sending} leftIcon={<Send className="h-4 w-4" />}>
                  Send message
                </Button>
              </form>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
