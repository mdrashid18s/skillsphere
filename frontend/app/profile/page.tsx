"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { BadgeCheck, CalendarDays, GraduationCap, KeyRound, MapPin, ShieldCheck, Trophy, UserRound, UsersRound } from "lucide-react";
import { ApiError } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Field, MobileField, NameField } from "@/components/common/Input";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { SelectMenu } from "@/components/common/SelectMenu";
import { CourseSwitch } from "@/components/profile/CourseSwitch";
import { MIN_BIRTH_DATE, birthDateError, cityError, maxBirthDate, mobileError, nameError } from "@/utils/validation";
import { formatDate } from "@/utils/format";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";
import { cn } from "@/utils/cn";

const BOARDS = ["CBSE", "ICSE / ISC", "State Board"];

type Form = { name: string; mobile: string; currentClass: string; board: string; targetExam: string; city: string; dateOfBirth: string; parentName: string; parentMobile: string };

/** Parent's number: optional, but if given 10 digits starting 6–9 and not the student's own. */
const parentMobileError = (v: string, own: string) => (!v ? undefined : mobileError(v) ? "Enter your parent’s 10-digit WhatsApp number (starting with 6–9)." : v === own ? "Use your parent’s number, not your own." : undefined);

function Label({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
  if (!htmlFor) return <p className="mb-1 text-[12.5px] font-medium text-navy-700">{children}</p>;
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[12.5px] font-medium text-navy-700">
      {children}
    </label>
  );
}

/**
 * My Profile: student identity (name + unique ID), personal details, parent WhatsApp,
 * enrolled courses, and account password link. No email or extra dashboard clutter.
 */
export default function ProfilePage() {
  const facts = useCatalogFacts();
  const { user, profile, updateProfile } = useAuth();
  const toast = useToast();
  const [saved, setSaved] = useState<Form | null>(null);
  const [form, setForm] = useState<Form>({ name: "", mobile: "", currentClass: "", board: "", targetExam: "", city: "", dateOfBirth: "", parentName: "", parentMobile: "" });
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
    };
    setForm(f);
    setSaved(f);
  }, [user, profile]);

  const dirty = useMemo(() => !!saved && (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== saved[k]), [form, saved]);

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

  return (
    <>
      <PageHeader title="My Profile" description="Details and courses" />

      {/* ------------------------------------------------ header */}
      <div className="no-hover mb-3 rounded-xl border border-navy-100 bg-white px-3.5 py-2.5 shadow-card sm:rounded-2xl sm:px-5 sm:py-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-400 font-display text-sm font-bold text-white sm:h-12 sm:w-12 sm:text-base">
              {user.name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="min-w-0 break-words font-display text-[15.5px] font-bold capitalize tracking-[-0.01em] text-navy-900 sm:truncate sm:text-[18px]">{user.name}</span>
                <StudentIdBadge id={user.code} />
                {user.emailVerifiedAt && <BadgeCheck className="h-4 w-4 shrink-0 text-success-600" aria-label="Verified" />}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-navy-500">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5 text-navy-400" /> Since {formatDate(user.createdAt, { month: "short", year: "numeric" })}
                </span>
              </p>
            </div>
          </div>
          <CourseSwitch className="mt-0 border-t-0 pt-0" />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-4">
        {/* ------------------------------------------------ form */}
        <div className="space-y-3">
          <form onSubmit={onSubmit} noValidate className="space-y-3">
            <Card className="rounded-xl sm:rounded-2xl">
              <CardHeader title="Personal details" subtitle="Contact info" action={<UserRound className="h-4 w-4 text-navy-400" />} />
              <CardBody className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2">
                <NameField compact label="Full name" value={form.name} onValueChange={(v) => set({ name: v })} error={errors.name} />
                <MobileField compact label="Mobile number" value={form.mobile} onValueChange={(v) => set({ mobile: v })} error={errors.mobile} />
                <Field compact label="City" maxLength={60} icon={<MapPin className="h-4 w-4" />} value={form.city} onChange={(e) => set({ city: e.target.value.replace(/[^\p{L} .-]/gu, "") })} error={errors.city} placeholder="e.g. Pune" />
                <Field compact label="Date of birth" type="date" min={MIN_BIRTH_DATE} max={maxBirthDate()} value={form.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} error={errors.dateOfBirth} hint={form.dateOfBirth ? formatDate(form.dateOfBirth, { day: "numeric", month: "short", year: "numeric" }) : undefined} />
              </CardBody>
            </Card>

            <Card className="rounded-xl sm:rounded-2xl">
              <CardHeader title="Parent / guardian" subtitle="Progress reports" action={<UsersRound className="h-4 w-4 text-navy-400" />} />
              <CardBody className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2">
                <NameField compact label="Parent's name" required={false} value={form.parentName} onValueChange={(v) => set({ parentName: v })} error={errors.parentName} placeholder="Optional" />
                <MobileField compact label="Parent's WhatsApp" required={false} value={form.parentMobile} onValueChange={(v) => set({ parentMobile: v })} error={errors.parentMobile} placeholder="10-digit number" />
              </CardBody>
            </Card>

            <div id="courses" className="scroll-mt-24">
              <Card className="rounded-xl border-accent-300 ring-1 ring-accent-400/25 sm:rounded-2xl">
                <CardHeader
                  title="My Enrolled Courses"
                  subtitle="Your chosen courses"
                  action={<GraduationCap className="h-4 w-4 text-royal-600" />}
                />
                <CardBody className="space-y-3">
                  <div className="rounded-xl border border-accent-200/80 bg-accent-50/60 px-3 py-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-royal-800">Enrolled</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {form.currentClass ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-navy-100 bg-white px-2.5 py-1 text-xs font-bold text-navy-900 shadow-sm">
                          <GraduationCap className="h-3.5 w-3.5 text-royal-600" />
                          Class {form.currentClass} {form.board ? `(${form.board})` : ""}
                        </span>
                      ) : null}
                      {form.targetExam ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-navy-100 bg-white px-2.5 py-1 text-xs font-bold text-navy-900 shadow-sm">
                          <Trophy className="h-3.5 w-3.5 text-royal-600" />
                          {form.targetExam}
                        </span>
                      ) : null}
                      {!form.currentClass && !form.targetExam && (
                        <span className="text-xs italic text-navy-500">No course selected yet. Choose below.</span>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2">
                    <div>
                      <Label>
                        <span className="inline-flex items-center gap-1.5">
                          <GraduationCap className="h-3.5 w-3.5 text-navy-400" /> School Class
                        </span>
                      </Label>
                      <SelectMenu
                        size="sm"
                        ariaLabel="School Class"
                        value={form.currentClass}
                        onChange={(v) => set({ currentClass: v, board: v ? form.board : "" })}
                        options={[
                          { value: "", label: "I'm not in school" },
                          ...(facts.classLevels ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map((c) => ({
                            value: String(c),
                            label: `Class ${c}`,
                          })),
                        ]}
                      />
                    </div>

                    {form.currentClass ? (
                      <div>
                        <Label>School Board</Label>
                        <SelectMenu
                          size="sm"
                          ariaLabel="School Board"
                          value={form.board}
                          onChange={(v) => set({ board: v })}
                          options={[
                            { value: "", label: "Select board" },
                            ...BOARDS.map((b) => ({ value: b, label: b })),
                          ]}
                        />
                      </div>
                    ) : (
                      <div className="hidden sm:block" aria-hidden />
                    )}

                    <div className="sm:col-span-2">
                      <Label htmlFor="pf-exam">
                        <span className="inline-flex items-center gap-1.5">
                          <Trophy className="h-3.5 w-3.5 text-navy-400" /> Competitive Entrance Exam
                        </span>
                      </Label>
                      <div id="pf-exam" role="radiogroup" className="flex flex-wrap gap-1.5">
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
                                "rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition sm:px-3 sm:text-[13px]",
                                on
                                  ? "bg-navy-900 text-white ring-navy-900"
                                  : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400",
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
              <div className="flex flex-col gap-2.5 rounded-xl border border-navy-900 bg-navy-900 px-3.5 py-2.5 text-white shadow-lift sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:px-4 sm:py-3">
                <p className="text-xs sm:text-sm">You have unsaved changes.</p>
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
        <aside className="space-y-3">
          <Card className="rounded-xl sm:rounded-2xl">
            <CardHeader title="Account & security" action={<ShieldCheck className={cn("h-4 w-4", user.emailVerifiedAt ? "text-success-600" : "text-warning-600")} />} />
            <CardBody className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-navy-500">Student ID</span>
                <StudentIdBadge id={user.code} />
              </div>
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-navy-500">Status</span>
                {user.emailVerifiedAt ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
              </div>
              <Link href="/dashboard/settings#password" className="flex items-center justify-between rounded-xl border border-navy-100 px-3 py-2 text-[13px] font-semibold text-navy-800 hover:border-navy-300">
                <span className="inline-flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-navy-400" /> {user.hasAutoPassword ? "Set your password" : "Change password"}
                </span>
                <span aria-hidden>→</span>
              </Link>
              <ButtonLink href="/subscription#purchases" variant="outline" size="sm" className="w-full justify-center">
                My plans &amp; receipts
              </ButtonLink>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
