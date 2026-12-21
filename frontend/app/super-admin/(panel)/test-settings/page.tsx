"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, BookOpen, Clock, FileClock, GraduationCap, ListChecks, Lock, MinusCircle, Pencil, PlusCircle, RotateCcw, Scale, ShieldCheck, Timer, Trophy, X } from "lucide-react";
import type { AdminTestRules, CourseRuleOverride, CourseTestRules } from "@/types/test";
import { ApiError } from "@/types/api";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { FreeTestsCard } from "@/components/admin/FreeTestsCard";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { SelectMenu } from "@/components/common/SelectMenu";
import { Field } from "@/components/common/Input";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { DEMO_MODE } from "@/utils/config";
import { formatMinutes } from "@/utils/format";
import { cn } from "@/utils/cn";

type Global = Omit<AdminTestRules, "courses">;
type Errors = Partial<Record<keyof Global, string>>;

/** Time limit as hours + minutes (stored as minutes). */
function DurationInput({ label, minutes, onChange, error, hint }: { label: string; minutes: number; onChange: (m: number) => void; error?: string; hint?: string }) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const unit = (u: string) => <span className="pointer-events-none pr-2.5 text-sm text-navy-400">{u}</span>;
  // One label row like every other field, so the inputs line up across the grid.
  return (
    <div>
      <p className="mb-1.5 block text-sm font-medium text-navy-700">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        <Field aria-label={`${label}: hours`} label="" className="[&>label]:hidden" type="number" min={0} max={6} value={h} onChange={(e) => onChange(Math.max(0, Number(e.target.value)) * 60 + m)} icon={<Clock className="h-4 w-4" />} trailing={unit("hr")} />
        <Field aria-label={`${label}: minutes`} label="" className="[&>label]:hidden" type="number" min={0} max={59} value={m} onChange={(e) => onChange(h * 60 + Math.min(59, Math.max(0, Number(e.target.value))))} icon={<Timer className="h-4 w-4" />} trailing={unit("min")} />
      </div>
      {/* Only an error (or a hint given on purpose) under the boxes; no "= 1 h" restating them. */}
      {(error || hint) && <p className={cn("mt-1.5 text-[13px]", error ? "text-danger-600" : "text-navy-500")}>{error ?? hint}</p>}
    </div>
  );
}

/** Section card in the student-portal style: blue icon tile, title, short subtitle and optional right control. */
function Section({ icon, title, subtitle, action, children }: { icon: ReactNode; title: string; subtitle: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-3.5 py-3 sm:px-5 sm:py-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl icon-chip sm:h-10 sm:w-10">{icon}</span>
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-semibold leading-tight text-navy-900 sm:text-base">{title}</h2>
            <p className="mt-0.5 truncate text-xs text-navy-500 sm:text-[13px]">{subtitle}</p>
          </div>
        </div>
        {action && <div className="shrink-0 max-sm:w-full">{action}</div>}
      </div>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

function validate(v: Global): Errors {
  const er: Errors = {};
  if (!(v.totalQuestions >= 10 && v.totalQuestions <= 200)) er.totalQuestions = "Between 10 and 200.";
  if (!(v.durationMinutes >= 10 && v.durationMinutes <= 360)) er.durationMinutes = "Between 10 minutes and 6 hours.";
  if (!(v.marksPerQuestion >= 1 && v.marksPerQuestion <= 10)) er.marksPerQuestion = "Between 1 and 10.";
  if (!(v.negativeMarks >= 0 && v.negativeMarks <= v.marksPerQuestion)) er.negativeMarks = "0 up to the marks for a correct answer.";
  if (!(v.practiceQuestions >= 5 && v.practiceQuestions <= 300)) er.practiceQuestions = "Between 5 and 300.";
  if (!(v.practiceMinutes >= 5 && v.practiceMinutes <= 360)) er.practiceMinutes = "Between 5 minutes and 6 hours.";
  if (!(Number.isInteger(v.maxWarnings) && v.maxWarnings >= 0 && v.maxWarnings <= 10)) er.maxWarnings = "Between 0 and 10.";
  return er;
}

export default function TestSettingsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => adminService.testRules(), []);
  const [v, setV] = useState<Global | null>(null);
  const [courses, setCourses] = useState<CourseTestRules[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [ruleTab, setRuleTab] = useState<"topic" | "practice">("topic");

  const apply = (d: AdminTestRules) => {
    const { courses: c, ...g } = d;
    setV(g);
    setCourses(c);
  };
  useEffect(() => {
    if (data) apply(data);
  }, [data]);

  const set = (patch: Partial<Global>) => v && setV({ ...v, ...patch });
  const num = (k: keyof Global) => (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: Number(e.target.value) } as Partial<Global>);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!v) return;
    const er = validate(v);
    setErrors(er);
    if (Object.keys(er).length) {
      if (er.totalQuestions || er.durationMinutes || er.marksPerQuestion || er.negativeMarks) setRuleTab("topic");
      else if (er.practiceQuestions || er.practiceMinutes) setRuleTab("practice");
      return;
    }
    setSaving(true);
    try {
      apply(await adminService.updateTestRules(v));
      toast.success("Test settings saved", DEMO_MODE ? "Demo mode: saved in this browser." : "New tests use these settings. Tests already running are not affected.");
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.errors).length) setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, m]) => [k, m[0]])));
      else toast.error("Couldn’t save settings", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequirePermission perm="test_settings">
      <PageHeader title="Test settings" description="Test rules for every class and exam." />
      {loading ? (
        <CardSkeleton label="Loading settings…" lines={6} className="max-w-5xl" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        v && (
          <div className="max-w-6xl space-y-4">
            <form onSubmit={save} noValidate className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <div className="space-y-4">
                <Section
                  icon={ruleTab === "topic" ? <ListChecks className="h-5 w-5" /> : <FileClock className="h-5 w-5" />}
                  title={ruleTab === "topic" ? "Topic tests" : "Practice tests"}
                  subtitle={ruleTab === "topic" ? "Default course rules." : "Whole-subject practice test."}
                  action={
                    <div role="tablist" aria-label="Test rule type" className="grid grid-cols-2 rounded-xl border border-navy-100 bg-surface p-0.5 sm:inline-flex">
                      {(
                        [
                          ["topic", "Topic test"],
                          ["practice", "Practice test"],
                        ] as const
                      ).map(([k, label]) => (
                        <button
                          key={k}
                          type="button"
                          role="tab"
                          aria-selected={ruleTab === k}
                          onClick={() => setRuleTab(k)}
                          className={cn(
                            "rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-[13px]",
                            ruleTab === k ? "bg-navy-900 text-white shadow-sm" : "text-navy-500 hover:text-navy-900",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  }
                >
                  {ruleTab === "topic" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Questions per test" type="number" min={10} max={200} value={v.totalQuestions} onChange={num("totalQuestions")} error={errors.totalQuestions} icon={<ListChecks className="h-4 w-4" />} />
                      <DurationInput label="Time limit" minutes={v.durationMinutes} onChange={(m) => set({ durationMinutes: m })} error={errors.durationMinutes} />
                      <Field label="Marks for a correct answer (+)" type="number" min={1} max={10} value={v.marksPerQuestion} onChange={num("marksPerQuestion")} error={errors.marksPerQuestion} icon={<PlusCircle className="h-4 w-4" />} />
                      <Field label="Marks deducted for a wrong answer (−)" type="number" min={0} max={10} value={v.negativeMarks} onChange={num("negativeMarks")} error={errors.negativeMarks} icon={<MinusCircle className="h-4 w-4" />} />
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Questions per practice test" type="number" min={5} max={300} value={v.practiceQuestions} onChange={num("practiceQuestions")} error={errors.practiceQuestions} icon={<ListChecks className="h-4 w-4" />} />
                      <DurationInput label="Time limit" minutes={v.practiceMinutes} onChange={(m) => set({ practiceMinutes: m })} error={errors.practiceMinutes} />
                    </div>
                  )}
                </Section>

                <Section icon={<ShieldCheck className="h-5 w-5" />} title="Screen lock & warnings" subtitle="Full-screen & tab switch warnings.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-sm font-medium text-navy-700">Screen lock</p>
                      <LockSwitch on={v.screenLock} onChange={(on) => set({ screenLock: on })} />
                    </div>
                    <Field
                      label="Warnings before auto-submit"
                      type="number"
                      min={0}
                      max={10}
                      value={v.maxWarnings}
                      onChange={num("maxWarnings")}
                      error={errors.maxWarnings}
                      disabled={!v.screenLock}
                      icon={<AlertTriangle className="h-4 w-4" />}
                    />
                  </div>
                </Section>
              </div>

              <aside className="h-fit space-y-4 lg:sticky lg:top-24">
                <Card className="p-4 sm:p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-royal-600">Students will see</p>
                  <dl className="mt-4 space-y-3 text-sm">
                    {[
                      ["Topic test", `${v.totalQuestions} Q · ${formatMinutes(v.durationMinutes)}`],
                      ["Marking", `+${v.marksPerQuestion} / −${v.negativeMarks}`],
                      ["Maximum score", String(v.totalQuestions * v.marksPerQuestion)],
                      ["Practice test", `up to ${v.practiceQuestions} Q · ${formatMinutes(v.practiceMinutes)}`],
                      ["Screen lock", lockLabel(v.screenLock, v.maxWarnings)],
                    ].map(([k, val]) => (
                      <div key={k} className="flex justify-between gap-3 border-b border-navy-100 pb-3 last:border-0 last:pb-0">
                        <dt className="text-navy-500">{k}</dt>
                        <dd className="text-right font-semibold text-navy-900">{val}</dd>
                      </div>
                    ))}
                  </dl>
                  <Button type="submit" variant="accent" loading={saving} className="mt-6 w-full font-bold">
                    Save settings
                  </Button>
                </Card>
              </aside>
            </form>

            <CourseRules courses={courses} global={v} onSaved={apply} />

            {can(user, "plans") && (
              <div className="max-w-xl">
                <FreeTestsCard />
              </div>
            )}
          </div>
        )
      )}
    </RequirePermission>
  );
}

/** "On · 3 warnings", "On · no warnings" or "Off". */
function lockLabel(on: boolean, warnings: number): string {
  if (!on) return "Off";
  return warnings === 0 ? "On · no warnings" : `On · ${warnings} ${warnings === 1 ? "warning" : "warnings"}`;
}

/** On / off switch for the screen lock. */
function LockSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn("flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-sm font-semibold transition", on ? "border-accent-300 bg-accent-50 text-navy-900" : "border-navy-200 bg-white text-navy-500")}
    >
      {on ? "On: full screen + tab check" : "Off: no full screen, no warnings"}
      <span className={cn("relative h-6 w-11 rounded-full transition", on ? "bg-accent-500" : "bg-navy-200")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ per-course rules */

type NumKey = Exclude<keyof CourseRuleOverride, "screenLock">;

function CourseRules({ courses, global, onSaved }: { courses: CourseTestRules[]; global: Global; onSaved: (d: AdminTestRules) => void }) {
  const [tab, setTab] = useState<"class" | "exam">("exam");
  const [editing, setEditing] = useState<string | null>(null);
  const list = useMemo(() => courses.filter((c) => c.type === tab), [courses, tab]);
  const customCount = courses.filter((c) => c.override).length;

  return (
    // no-hover: this box holds many course cards, so hovering it must not light up every icon at once.
    <Card className="no-hover">
      <CardHeader
        className="pb-2.5 sm:pb-3"
        title="Course-wise rules"
        subtitle={customCount ? `Custom rules · ${customCount} customised.` : "Custom rules per course."}
        action={
          <div role="tablist" className="no-hover grid grid-cols-2 rounded-xl border border-navy-100 bg-surface p-0.5 sm:inline-flex">
            {(
              [
                ["exam", "Entrance exams", Trophy, "Entrance"],
                ["class", "Classes", GraduationCap, "Classes"],
              ] as const
            ).map(([k, label, Icon, short]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => {
                  setTab(k);
                  setEditing(null);
                }}
                className={cn("flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition sm:px-3 sm:text-sm", tab === k ? "bg-navy-900 text-white shadow-sm" : "text-navy-500 hover:text-navy-900")}
              >
                <Icon className={cn("h-4 w-4 shrink-0", tab === k && "text-royal-300")} />
                <span className="min-[400px]:hidden">{short}</span>
                <span className="hidden min-[400px]:inline">{label}</span>
              </button>
            ))}
          </div>
        }
      />
      {DEMO_MODE ? (
        <p className="border-t border-navy-100 px-3.5 py-4 text-sm text-navy-500 sm:px-5">Course-wise rules need the live backend.</p>
      ) : !list.length ? (
        <p className="border-t border-navy-100 px-3.5 py-4 text-sm text-navy-500 sm:px-5">No {tab === "exam" ? "entrance exams" : "classes"} yet. Add them in the catalog.</p>
      ) : (
        // One simple card per course (two or three side by side on wider screens); the one being edited takes the whole row.
        <ul className="grid gap-2.5 px-3 pb-3 sm:grid-cols-2 sm:px-5 sm:pb-5 2xl:grid-cols-3">
          {list.map((c) => (
            <CourseRow key={`${c.type}:${c.id}`} course={c} global={global} open={editing === `${c.type}:${c.id}`} onToggle={(o) => setEditing(o ? `${c.type}:${c.id}` : null)} onSaved={onSaved} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function CourseRow({ course, global, open, onToggle, onSaved }: { course: CourseTestRules; global: Global; open: boolean; onToggle: (open: boolean) => void; onSaved: (d: AdminTestRules) => void }) {
  const toast = useToast();
  const o = course.override ?? {};
  const eff = (k: keyof CourseRuleOverride) => o[k] ?? global[k];
  const [draft, setDraft] = useState<CourseRuleOverride>(o);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(course.override ?? {});
      setErrors({});
    }
  }, [open, course.override]);

  const qCount = eff("totalQuestions");
  const dur = formatMinutes(Number(eff("durationMinutes")));
  const posM = eff("marksPerQuestion");
  const negM = eff("negativeMarks");
  const pqCount = eff("practiceQuestions");
  const pDur = formatMinutes(Number(eff("practiceMinutes")));
  const lockOn = Boolean(eff("screenLock"));
  const warnCount = eff("maxWarnings");

  // Four small tiles, each with its own coloured icon (a `tone-*` class: the global icon-chip style
  // colours the chip from it); a tile this course changed gets a blue ring.
  const summaryGroups: { label: string; value: ReactNode; custom: boolean; Icon: typeof ListChecks; tone: string }[] = [
    {
      label: "Topic test",
      value: `${qCount} Q · ${dur}`,
      custom: o.totalQuestions !== undefined || o.durationMinutes !== undefined,
      Icon: ListChecks,
      tone: "tone-info",
    },
    {
      label: "Practice",
      value: `${pqCount} Q · ${pDur}`,
      custom: o.practiceQuestions !== undefined || o.practiceMinutes !== undefined,
      Icon: BookOpen,
      tone: "tone-success",
    },
    {
      label: "Marking",
      value: (
        <>
          <span className="text-success-600">+{posM}</span> / <span className="text-danger-600">−{negM}</span>
        </>
      ),
      custom: o.marksPerQuestion !== undefined || o.negativeMarks !== undefined,
      Icon: Scale,
      tone: "tone-warning",
    },
    {
      label: "Screen lock",
      value: lockOn ? `On · ${warnCount} warn` : "Off",
      custom: o.screenLock !== undefined || o.maxWarnings !== undefined,
      Icon: Lock,
      tone: "tone-danger",
    },
  ];
  // The course's short mark in the tile: "Class 10" → "10", "CUET" → "CU", "JEE Main" → "JM".
  const mark = /\d+/.exec(course.name)?.[0] ?? (course.name.split(/\s+/).filter(Boolean).length > 1 ? course.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2) : course.name.slice(0, 2)).toUpperCase();

  const send = async (values: CourseRuleOverride) => {
    setBusy(true);
    try {
      onSaved(await adminService.updateCourseTestRules(course.type, course.id, values));
      toast.success(Object.keys(values).length ? `${course.name} rules saved` : `${course.name} uses the default rules again`);
      onToggle(false);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.errors).length) setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, m]) => [k, m[0]])));
      else toast.error("Couldn’t save", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const numField = (k: NumKey, label: string) => (
    <Field
      label={label}
      type="number"
      placeholder={`Default: ${global[k]}`}
      value={draft[k] ?? ""}
      onChange={(e) => setDraft({ ...draft, [k]: e.target.value === "" ? undefined : Number(e.target.value) })}
      error={errors[k]}
    />
  );

  const durField = (k: "durationMinutes" | "practiceMinutes", label: string) =>
    draft[k] === undefined ? (
      <div>
        <p className="mb-1.5 text-sm font-medium text-navy-800">{label}</p>
        <button type="button" onClick={() => setDraft({ ...draft, [k]: global[k] })} className="flex h-11 w-full items-center justify-between rounded-xl border border-dashed border-navy-200 px-3 text-sm text-navy-500 hover:border-accent-300 hover:text-navy-800">
          Default: {formatMinutes(global[k])} <span className="font-semibold text-royal-700">Change</span>
        </button>
      </div>
    ) : (
      <div>
        <DurationInput label={label} minutes={draft[k] ?? 0} onChange={(m) => setDraft({ ...draft, [k]: m })} error={errors[k]} />
        <button type="button" onClick={() => setDraft({ ...draft, [k]: undefined })} className="mt-1 text-xs font-semibold text-navy-500 hover:text-navy-900">
          Use default
        </button>
      </div>
    );

  return (
    <li className={cn("min-w-0 rounded-2xl border border-navy-100 bg-white p-3 shadow-sm sm:p-3.5", open && "col-span-full")}>
      {/* The course: its short mark, name and Default / Custom; reset and edit as small icon buttons. */}
      <div className="flex items-center gap-2 min-[400px]:gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-royal-50 text-[13px] font-bold text-royal-700 min-[400px]:h-11 min-[400px]:w-11 min-[400px]:text-sm" aria-hidden>
          {mark}
        </span>
        {/* Name, then Default / Custom on the same line to its right. */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 min-[400px]:gap-2">
          <p className="truncate text-[14px] font-bold leading-tight text-navy-900 min-[400px]:text-[15px]">{course.name}</p>
          <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold leading-4 min-[400px]:px-2 min-[400px]:text-[11px]", course.override ? "bg-royal-600 text-white" : "bg-royal-50 text-royal-700")}>
            {course.override ? "Custom" : "Default"}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {course.override && !open && (
            <button type="button" disabled={busy} onClick={() => void send({})} title="Use the default rules again" aria-label={`Reset ${course.name} to the default rules`} className="grid h-9 w-9 place-items-center rounded-xl border border-navy-200 text-navy-500 transition hover:border-navy-300 hover:text-navy-900 disabled:opacity-50">
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={() => onToggle(!open)} title={open ? "Close" : "Edit rules"} aria-label={open ? `Close ${course.name} rules` : `Edit ${course.name} rules`} aria-expanded={open} className="grid h-9 w-9 place-items-center rounded-xl border border-navy-200 text-navy-600 transition hover:border-navy-300 hover:text-navy-900">
            {open ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Always two tiles a row; the label ("Topic test") sits to the right of its icon. On the narrowest
          phones the value goes on the line below across the whole tile, so it is never cut short; from 400px
          the icon spans both lines, with the value under the label. */}
      <dl className={cn("mt-3 grid grid-cols-2 gap-2", open && "lg:grid-cols-4")}>
        {summaryGroups.map((g) => (
          <div key={g.label} className={cn("grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1.5 gap-y-1 rounded-xl bg-surface px-2 py-2 min-[400px]:gap-x-2.5 min-[400px]:gap-y-0 min-[400px]:px-2.5", g.custom && "bg-royal-50/60 ring-1 ring-inset ring-royal-200")}>
            <span className={cn("icon-chip grid h-7 w-7 shrink-0 place-items-center rounded-lg min-[400px]:row-span-2 min-[400px]:h-8 min-[400px]:w-8", g.tone)} aria-hidden>
              <g.Icon className="h-4 w-4" />
            </span>
            <dt className="truncate text-xs text-navy-500">{g.label}</dt>
            <dd className="col-span-2 truncate text-[13px] font-bold tabular-nums text-navy-900 min-[400px]:col-span-1 min-[400px]:col-start-2">{g.value}</dd>
          </div>
        ))}
      </dl>

      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(Object.fromEntries(Object.entries(draft).filter(([, val]) => val !== undefined)) as CourseRuleOverride);
          }}
          className="mt-4 rounded-2xl border border-accent-200 bg-accent-50/30 p-5"
        >
          <p className="mb-4 text-sm text-navy-600">Leave a field empty to use the default rule.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {numField("totalQuestions", "Questions per test")}
            {durField("durationMinutes", "Time limit")}
            {numField("marksPerQuestion", "Marks for a correct answer (+)")}
            {numField("negativeMarks", "Marks deducted for a wrong answer (−)")}
            {numField("practiceQuestions", "Practice test questions")}
            {durField("practiceMinutes", "Practice test time")}
            <div>
              <label htmlFor={`lock-${course.type}-${course.id}`} className="mb-1.5 block text-sm font-medium text-navy-700">
                Screen lock
              </label>
              <SelectMenu
                value={draft.screenLock === undefined ? "" : draft.screenLock ? "on" : "off"}
                onChange={(val) => setDraft({ ...draft, screenLock: val === "" ? undefined : val === "on" })}
                ariaLabel={`Screen lock for ${course.name}`}
                className="w-full"
                buttonClassName="h-11 rounded-xl border-navy-200 px-3.5 font-normal text-[15px]"
                options={[
                  { value: "", label: `Default (${global.screenLock ? "On" : "Off"})` },
                  { value: "on", label: "On" },
                  { value: "off", label: "Off (no full screen, no warnings)" },
                ]}
              />
              {errors.screenLock && <p className="mt-1.5 text-[13px] text-danger-600">{errors.screenLock}</p>}
            </div>
            {numField("maxWarnings", "Warnings before auto-submit (0–10)")}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onToggle(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={busy}>
              Save {course.name} rules
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
