"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { BadgeCheck, CalendarDays, Crown, GraduationCap, KeyRound, Mail, MapPin, ShieldCheck, Target, Trophy, UserRound, UsersRound } from "lucide-react";
import { ApiError } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { EmailField, Field, MobileField, NameField } from "@/components/common/Input";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { FreeTestsMeter } from "@/components/subscription/FreeTestsMeter";
import { PurchasesCard } from "@/components/profile/PurchasesCard";
import { ReferralCard } from "@/components/profile/ReferralCard";
import { CourseSwitch } from "@/components/profile/CourseSwitch";
import { BadgeProgress, useMyBadge } from "@/components/badges/Badges";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { insightsService } from "@/services/insights.service";
import { MIN_BIRTH_DATE, birthDateError, cityError, emailError, maxBirthDate, mobileError, nameError } from "@/utils/validation";
import { formatDate } from "@/utils/format";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";
import { cn } from "@/utils/cn";

const selectCls = "h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-[15px] text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100";
const BOARDS = ["CBSE", "ICSE / ISC", "State Board"];

type Form = { name: string; mobile: string; currentClass: string; board: string; targetExam: string; city: string; dateOfBirth: string; parentName: string; parentMobile: string; parentEmail: string };

/** Parent's number: optional, but if given 10 digits starting 6–9 and not the student's own. */
const parentMobileError = (v: string, own: string) => (!v ? undefined : mobileError(v) ? "Enter your parent’s 10-digit WhatsApp number (starting with 6–9)." : v === own ? "Use your parent’s number, not your own." : undefined);

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-navy-700">
      {children}
    </label>
  );
}

/**
 * My Profile: who you are (header with overall percentage and plan), how complete the profile is,
 * personal details and study goals (saved together, with an unsaved-changes bar), free tests and security.
 */
export default function ProfilePage() {
  const facts = useCatalogFacts();
  const { user, profile, updateProfile } = useAuth();
  const toast = useToast();
  const access = useAsync(() => subscriptionService.summary(), []);
  const skill = useAsync(() => insightsService.dashboard(), []);
  const myBadge = useMyBadge().data;
  const [saved, setSaved] = useState<Form | null>(null);
  const [form, setForm] = useState<Form>({ name: "", mobile: "", currentClass: "", board: "", targetExam: "", city: "", dateOfBirth: "", parentName: "", parentMobile: "", parentEmail: "" });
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
      parentName: profile.parentName ?? "",
      parentMobile: profile.parentMobile ?? "",
      parentEmail: profile.parentEmail ?? "",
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
      Object.entries({
        name: nameError(form.name),
        mobile: mobileError(form.mobile),
        city: cityError(form.city),
        dateOfBirth: birthDateError(form.dateOfBirth),
        parentMobile: parentMobileError(form.parentMobile, form.mobile),
        parentName: nameError(form.parentName, false),
        parentEmail: emailError(form.parentEmail, false),
      }).filter(([, v]) => v),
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
        parentName: form.parentName.trim() || null,
        parentMobile: form.parentMobile || null,
        parentEmail: form.parentEmail.trim().toLowerCase() || null,
      });
      toast.success("Profile saved");
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.errors).length) {
        setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v[0]])));
        toast.error("Check the highlighted fields");
        return;
      }
      toast.error("Couldn't save your profile", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const overall = Number(skill.data?.overallPercent ?? 0);
  const tests = skill.data?.testsCompleted ?? profile.testsCompleted;
  const plan = access.data?.active[0];

  return (
    <>
      <PageHeader title="My Profile" description="Your details, goals and plan in one place." />

      {/* ------------------------------------------------ header */}
      <div className="no-hover mb-6 rounded-2xl border border-navy-100 bg-white px-4 py-4 shadow-card sm:px-6">
        <div className="flex flex-col gap-3.5 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-400 font-display text-base font-bold text-white sm:h-14 sm:w-14 sm:text-lg">
              {user.name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5">
                <span className="min-w-0 break-words font-display text-[17px] font-bold capitalize sm:text-[19px] sm:truncate tracking-[-0.01em] text-navy-900">{user.name}</span>
                {user.emailVerifiedAt && <BadgeCheck className="h-[18px] w-[18px] shrink-0 text-success-600" aria-label="Verified" />}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-navy-500">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-navy-400" /> <span className="min-w-0 [overflow-wrap:anywhere] sm:truncate">{user.email.split("@")[0]}@<wbr />{user.email.split("@").slice(1).join("@")}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-navy-400" /> Member since {formatDate(user.createdAt, { month: "short", year: "numeric" })}
                </span>
              </p>
            </div>
          </div>

          {/* Quick figures, side by side with thin dividers. */}
          <dl className="grid grid-cols-3 divide-x divide-navy-100 rounded-xl bg-surface/70 py-2 ring-1 sm:py-2.5 ring-inset ring-navy-100 lg:min-w-[400px]">
            <div className="min-w-0 px-3 sm:px-4">
              <dt className="text-[11.5px] font-medium text-navy-500">Overall</dt>
              <dd className="mt-0.5 font-display text-[18px] font-bold tabular-nums text-navy-900">{tests ? `${overall.toFixed(1)}%` : "—"}</dd>
            </div>
            <div className="min-w-0 px-3 sm:px-4">
              <dt className="text-[11.5px] font-medium text-navy-500">Tests taken</dt>
              <dd className="mt-0.5 font-display text-[18px] font-bold tabular-nums text-navy-900">{tests}</dd>
            </div>
            <div className="min-w-0 px-3 sm:px-4">
              <dt className="text-[11.5px] font-medium text-navy-500">Plan</dt>
              {/* A long plan name wraps onto a second line instead of being cut. */}
              <dd className="mt-0.5 break-words font-display text-[14px] font-bold leading-tight text-navy-900 sm:text-[15px] sm:leading-[27px]" title={access.data?.active.map((a) => a.planName).join(", ")}>
                {(access.data?.active.length ?? 0) > 1 ? `${access.data!.active.length} packages` : plan ? plan.planName : access.data ? `${access.data.freeRemaining} free left` : "—"}
              </dd>
            </div>
          </dl>
        </div>
        {/* Course switch (only with more than one course) and, on the right, the badge with its points
            (the same as on the dashboard); the badge opens the Badges page. */}
        {/* Phones: course chips, then the badge across the full width, both lined up on the left. */}
        <div className="mt-3.5 flex flex-col gap-3 border-t border-navy-100 pt-3 empty:hidden sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pt-3.5">
          <CourseSwitch className="mt-0 border-t-0 pt-0" />
          {myBadge && <BadgeProgress data={myBadge} className="w-full sm:ml-auto sm:w-auto" />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ------------------------------------------------ form */}
        <div className="space-y-6">
          <form onSubmit={onSubmit} noValidate className="space-y-6">
          <Card>
            <CardHeader title="Personal details" subtitle="Used on your results and to reach you." action={<UserRound className="h-5 w-5 text-navy-400" />} />
            <CardBody className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <NameField label="Full name" value={form.name} onValueChange={(v) => set({ name: v })} error={errors.name} hint="Letters and spaces only" />
              <MobileField label="Mobile number" value={form.mobile} onValueChange={(v) => set({ mobile: v })} error={errors.mobile} hint="10 digits, starts with 6–9" />
              <Field label="City" maxLength={60} icon={<MapPin className="h-4 w-4" />} value={form.city} onChange={(e) => set({ city: e.target.value.replace(/[^\p{L} .-]/gu, "") })} error={errors.city} placeholder="e.g. Pune" />
              <Field label="Date of birth" type="date" min={MIN_BIRTH_DATE} max={maxBirthDate()} value={form.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} error={errors.dateOfBirth} hint={form.dateOfBirth ? `Saved as ${formatDate(form.dateOfBirth, { day: "numeric", month: "long", year: "numeric" })}` : "Optional"} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Parent / guardian" subtitle="The SkillSphere team can send your progress report to this WhatsApp number." action={<UsersRound className="h-5 w-5 text-navy-400" />} />
            <CardBody className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <NameField label="Parent's name" required={false} value={form.parentName} onValueChange={(v) => set({ parentName: v })} error={errors.parentName} placeholder="e.g. Sunita Sharma" hint="Optional" />
              <MobileField label="Parent's WhatsApp number" required={false} value={form.parentMobile} onValueChange={(v) => set({ parentMobile: v })} error={errors.parentMobile} hint="10 digits, starts with 6–9" />
              <EmailField label="Parent's email" required={false} value={form.parentEmail} onValueChange={(v) => set({ parentEmail: v })} error={errors.parentEmail} hint="Optional" className="sm:col-span-2" />
            </CardBody>
          </Card>

          <div id="courses" className="scroll-mt-24">
            <Card className="ring-2 ring-accent-400/20 border-accent-300">
              <CardHeader
                title="My Enrolled Courses & Add Another Course"
                subtitle="Only your selected courses appear on your dashboard and test screens. You can add or change courses anytime."
                action={<GraduationCap className="h-5 w-5 text-royal-600" />}
              />
              <CardBody className="space-y-6">
                {/* Active enrolled course summary */}
                <div className="rounded-2xl bg-accent-50/60 border border-accent-200/80 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-royal-800">Currently Enrolled Courses</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {form.currentClass ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-navy-900 border border-navy-100 shadow-sm">
                        <GraduationCap className="h-3.5 w-3.5 text-royal-600" />
                        Class {form.currentClass} {form.board ? `(${form.board})` : ""}
                      </span>
                    ) : null}
                    {form.targetExam ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-navy-900 border border-navy-100 shadow-sm">
                        <Trophy className="h-3.5 w-3.5 text-royal-600" />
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
        </div>

        {/* ------------------------------------------------ side */}
        <aside className="space-y-6">
          <Card>
            <CardBody>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-navy-900">Profile complete</p>
                <span className="font-display text-lg font-bold tabular-nums text-navy-900">{completeness}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-navy-100">
                <div className={cn("h-full rounded-full transition-all", completeness === 100 ? "bg-success-500" : "bg-royal-500")} style={{ width: `${completeness}%` }} />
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

          <ReferralCard />

          {plan && (
            // My plan → light green card, gold crown (reward), green action.
            <Card className="tone-success tint no-hover">
              <CardBody>
                <p className="flex items-center gap-2.5 text-sm font-semibold text-navy-900">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gold-50 text-gold-600 ring-1 ring-inset ring-gold-200/80">
                    <Crown className="h-3.5 w-3.5" />
                  </span>
                  {plan.planName}
                </p>
                <p className="mt-2 text-sm text-navy-600">{plan.testsLeft === null ? "Unlimited tests" : `${plan.testsLeft} of ${plan.testCount} tests left`}</p>
                <ButtonLink href="/subscription" size="sm" variant="outline" className="mt-3 w-full border-success-200 text-success-700 hover:border-success-300 hover:bg-success-50 hover:text-success-800">
                  My plan
                </ButtonLink>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Sign-in & security" action={<ShieldCheck className={cn("h-5 w-5", user.emailVerifiedAt ? "text-success-600" : "text-warning-600")} />} />
            <CardBody className="space-y-3 pt-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-navy-500">Email</span>
                <span className="min-w-0 text-right font-medium text-navy-900 [overflow-wrap:anywhere] sm:truncate">{user.email.split("@")[0]}@<wbr />{user.email.split("@").slice(1).join("@")}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-navy-500">Status</span>
                {user.emailVerifiedAt ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
              </div>
              <Link href="/dashboard/settings#password" className="flex items-center justify-between rounded-xl border border-navy-100 px-3 py-2.5 text-sm font-semibold text-navy-800 hover:border-navy-300">
                <span className="inline-flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-navy-400" /> {user.hasAutoPassword ? "Set your password" : "Change password"}
                </span>
                <span aria-hidden>→</span>
              </Link>
            </CardBody>
          </Card>
        </aside>
      </div>

      {/* Full width row: the packages bought with their receipts. (Changing the password lives in Settings.) */}
      <div className="mt-6">
        <PurchasesCard active={access.data?.active ?? []} />
      </div>
    </>
  );
}
