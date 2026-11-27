"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { BadgeCheck, CalendarDays, Crown, GraduationCap, KeyRound, Mail, MapPin, Phone, ShieldCheck, Target, Trophy, UserRound } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Field } from "@/components/common/Input";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { FreeTestsMeter } from "@/components/subscription/FreeTestsMeter";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { insightsService } from "@/services/insights.service";
import { MIN_BIRTH_DATE, birthDateError, cityError, cleanMobile, cleanName, maxBirthDate, mobileError, nameError } from "@/utils/validation";
import { formatDate } from "@/utils/format";
import { scoreColor } from "@/utils/scoreColor";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";
import { cn } from "@/utils/cn";

const selectCls = "h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-[15px] text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100";
const BOARDS = ["CBSE", "ICSE / ISC", "State Board"];

type Form = { name: string; mobile: string; currentClass: string; board: string; targetExam: string; city: string; dateOfBirth: string };

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-navy-700">
      {children}
    </label>
  );
}

/**
 * My Profile: who you are (header with skill score and plan), how complete the profile is,
 * personal details and study goals (saved together, with an unsaved-changes bar), free tests and security.
 */
export default function ProfilePage() {
  const facts = useCatalogFacts();
  const { user, profile, updateProfile } = useAuth();
  const toast = useToast();
  const access = useAsync(() => subscriptionService.summary(), []);
  const skill = useAsync(() => insightsService.dashboard(), []);
  const [saved, setSaved] = useState<Form | null>(null);
  const [form, setForm] = useState<Form>({ name: "", mobile: "", currentClass: "", board: "", targetExam: "", city: "", dateOfBirth: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || !profile) return;
    const f: Form = {
      name: user.name,
      mobile: user.mobile,
      currentClass: profile.currentClass ? String(profile.currentClass) : "",
      board: profile.board ?? "",
      targetExam: profile.targetExam ?? "",
      city: profile.city ?? "",
      dateOfBirth: profile.dateOfBirth ?? "",
    };
    setForm(f);
    setSaved(f);
  }, [user, profile]);

  const dirty = useMemo(() => !!saved && (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== saved[k]), [form, saved]);

  // Profile completeness: the fields that make recommendations better.
  const checklist = [
    { label: "Name and mobile", done: !!form.name && !!form.mobile },
    { label: "Your class or target exam", done: !!form.currentClass || !!form.targetExam },
    { label: "Board", done: !!form.board || !form.currentClass },
    { label: "City", done: !!form.city },
    { label: "Date of birth", done: !!form.dateOfBirth },
  ];
  const completeness = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);

  if (!user || !profile) return null;

  const set = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };

  const onSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    const errs = Object.fromEntries(
      Object.entries({ name: nameError(form.name), mobile: mobileError(form.mobile), city: cityError(form.city), dateOfBirth: birthDateError(form.dateOfBirth) }).filter(([, v]) => v),
    ) as Record<string, string>;
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error("Check the highlighted fields");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name: form.name.trim(),
        mobile: form.mobile,
        currentClass: form.currentClass ? Number(form.currentClass) : null,
        board: form.currentClass ? form.board || null : null,
        targetExam: form.targetExam || null,
        city: form.city.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
      });
      toast.success("Profile saved");
    } catch (err) {
      toast.error("Couldn't save your profile", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const score = skill.data?.skillScore ?? 0;
  const tests = skill.data?.testsCompleted ?? profile.testsCompleted;
  const plan = access.data?.active[0];

  return (
    <>
      <PageHeader title="My Profile" description="Your details, goals and plan in one place. A complete profile gets better test recommendations." />

      {/* ------------------------------------------------ header */}
      <div className="no-hover relative mb-6 overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#18202F_0%,#232E44_60%,#2A3550_100%)] p-6 text-white shadow-card sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent-400/10" aria-hidden />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-5">
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#EDD089,#C9A24D)] font-display text-2xl font-bold text-navy-950 ring-4 ring-white/10">
              {user.name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-2xl font-bold">{user.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-navy-200">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> {user.email}
                </span>
                {user.emailVerifiedAt && (
                  <span className="inline-flex items-center gap-1 text-success-500">
                    <BadgeCheck className="h-3.5 w-3.5" /> Verified
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" /> Member since {formatDate(user.createdAt, { month: "short", year: "numeric" })}
                </span>
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-3 lg:min-w-[420px]">
            <div className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-300">Skill score</dt>
              <dd className="mt-1 font-display text-2xl font-bold tabular-nums" style={{ color: tests ? scoreColor(score) : undefined }}>
                {tests ? score : "—"}
              </dd>
            </div>
            <div className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-300">Tests taken</dt>
              <dd className="mt-1 font-display text-2xl font-bold tabular-nums">{tests}</dd>
            </div>
            <div className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-inset ring-white/10">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-300">Plan</dt>
              <dd className="mt-1 truncate font-display text-base font-bold text-accent-300">{plan ? plan.planName : access.data ? `${access.data.freeRemaining} free left` : "—"}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ------------------------------------------------ form */}
        <form onSubmit={onSubmit} noValidate className="space-y-6">
          <Card>
            <CardHeader title="Personal details" subtitle="Used on your results and to reach you." action={<UserRound className="h-5 w-5 text-navy-400" />} />
            <CardBody className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <Field label="Full name" maxLength={60} value={form.name} onChange={(e) => set({ name: cleanName(e.target.value) })} error={errors.name} hint="Letters and spaces only" />
              <Field label="Mobile number" type="tel" inputMode="numeric" maxLength={10} icon={<Phone className="h-4 w-4" />} value={form.mobile} onChange={(e) => set({ mobile: cleanMobile(e.target.value) })} error={errors.mobile} hint="10 digits, numbers only" />
              <Field label="City" maxLength={60} icon={<MapPin className="h-4 w-4" />} value={form.city} onChange={(e) => set({ city: e.target.value.replace(/[^\p{L} .-]/gu, "") })} error={errors.city} placeholder="e.g. Pune" />
              <Field label="Date of birth" type="date" min={MIN_BIRTH_DATE} max={maxBirthDate()} value={form.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} error={errors.dateOfBirth} hint={form.dateOfBirth ? `Saved as ${formatDate(form.dateOfBirth, { day: "numeric", month: "long", year: "numeric" })}` : "Optional"} />
            </CardBody>
          </Card>

          <div id="courses" className="scroll-mt-24">
            <Card className="ring-2 ring-accent-400/20 border-accent-300">
              <CardHeader
                title="My Enrolled Courses & Add Another Course"
                subtitle="Only your selected courses appear on your dashboard and test screens. You can add or change courses anytime."
                action={<GraduationCap className="h-5 w-5 text-accent-600" />}
              />
              <CardBody className="space-y-6">
                {/* Active enrolled course summary */}
                <div className="rounded-2xl bg-accent-50/60 border border-accent-200/80 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-accent-800">Currently Enrolled Courses</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {form.currentClass ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-navy-900 border border-navy-100 shadow-sm">
                        <GraduationCap className="h-3.5 w-3.5 text-accent-600" />
                        Class {form.currentClass} {form.board ? `(${form.board})` : ""}
                      </span>
                    ) : null}
                    {form.targetExam ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-navy-900 border border-navy-100 shadow-sm">
                        <Trophy className="h-3.5 w-3.5 text-accent-600" />
                        {form.targetExam}
                      </span>
                    ) : null}
                    {!form.currentClass && !form.targetExam && (
                      <span className="text-xs text-navy-500 italic">No course selected yet. Choose a class or exam below.</span>
                    )}
                  </div>
                </div>

                <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="pf-class">
                      <span className="inline-flex items-center gap-1.5">
                        <GraduationCap className="h-4 w-4 text-navy-400" /> School Class
                      </span>
                    </Label>
                    <select
                      id="pf-class"
                      className={selectCls}
                      value={form.currentClass}
                      onChange={(e) => set({ currentClass: e.target.value, board: e.target.value ? form.board : "" })}
                    >
                      <option value="">I&apos;m not in school</option>
                      {(facts.classLevels ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map((c) => (
                        <option key={c} value={c}>
                          Class {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {form.currentClass ? (
                    <div>
                      <Label htmlFor="pf-board">School Board</Label>
                      <select id="pf-board" className={selectCls} value={form.board} onChange={(e) => set({ board: e.target.value })}>
                        <option value="">Select board</option>
                        {BOARDS.map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="hidden sm:block" aria-hidden />
                  )}

                  <div className="sm:col-span-2">
                    <Label htmlFor="pf-exam">
                      <span className="inline-flex items-center gap-1.5">
                        <Trophy className="h-4 w-4 text-navy-400" /> Add / Choose Competitive Entrance Exam
                      </span>
                    </Label>
                    <p className="mb-2 text-xs text-navy-500">
                      Preparing for a competitive entrance exam? Select one to add its test track alongside your class.
                    </p>
                    <div id="pf-exam" role="radiogroup" className="flex flex-wrap gap-2">
                      {["", ...(facts.exams?.map((e) => e.label) ?? ["NEET", "JEE Main", "JEE Advanced", "BITSAT"])].map((x) => {
                        const on = form.targetExam === x;
                        return (
                          <button
                            key={x || "none"}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => set({ targetExam: x })}
                            className={cn(
                              "rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-inset transition",
                              on
                                ? "bg-navy-900 text-white ring-navy-900"
                                : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400"
                            )}
                          >
                            {x || "None (School only)"}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Save bar: only when something changed. */}
          <div className={cn("sticky bottom-4 z-20 transition-all duration-200", dirty ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0")}>
            <div className="flex flex-col gap-3 rounded-2xl border border-navy-900 bg-navy-900 px-4 py-3 text-white shadow-lift sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">You have unsaved changes.</p>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white" onClick={() => saved && setForm(saved)} disabled={saving}>
                  Discard
                </Button>
                <Button type="submit" variant="accent" size="sm" loading={saving}>
                  Save changes
                </Button>
              </div>
            </div>
          </div>
        </form>

        {/* ------------------------------------------------ side */}
        <aside className="space-y-6">
          <Card>
            <CardBody>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-navy-900">Profile complete</p>
                <span className="font-display text-lg font-bold tabular-nums text-navy-900">{completeness}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-navy-100">
                <div className={cn("h-full rounded-full transition-all", completeness === 100 ? "bg-success-500" : "bg-accent-500")} style={{ width: `${completeness}%` }} />
              </div>
              <ul className="mt-4 space-y-2">
                {checklist.map((c) => (
                  <li key={c.label} className={cn("flex items-center gap-2 text-sm", c.done ? "text-navy-400 line-through decoration-navy-200" : "text-navy-700")}>
                    <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-full", c.done ? "bg-success-500 text-white" : "border border-navy-300")}>{c.done && <BadgeCheck className="h-3 w-3" />}</span>
                    {c.label}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          {access.data && <FreeTestsMeter summary={access.data} />}

          {plan && (
            <Card>
              <CardBody>
                <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <Crown className="h-4 w-4 text-accent-600" /> {plan.planName}
                </p>
                <p className="mt-1 text-sm text-navy-500">{plan.testsLeft === null ? "Unlimited tests" : `${plan.testsLeft} of ${plan.testCount} tests left`}</p>
                <ButtonLink href="/subscription" size="sm" variant="outline" className="mt-3 w-full">
                  My plan
                </ButtonLink>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Sign-in & security" action={<ShieldCheck className="h-5 w-5 text-navy-400" />} />
            <CardBody className="space-y-3 pt-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-navy-500">Email</span>
                <span className="truncate font-medium text-navy-900">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-navy-500">Status</span>
                {user.emailVerifiedAt ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
              </div>
              <Link href="/dashboard/settings" className="flex items-center justify-between rounded-xl border border-navy-100 px-3 py-2.5 text-sm font-semibold text-navy-800 hover:border-navy-300">
                <span className="inline-flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-navy-400" /> Change password
                </span>
                <span aria-hidden>→</span>
              </Link>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
