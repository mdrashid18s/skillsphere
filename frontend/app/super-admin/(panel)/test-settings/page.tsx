"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, Clock, FileClock, GraduationCap, ListChecks, MinusCircle, Pencil, PlusCircle, RotateCcw, ShieldCheck, Timer, Trophy, X } from "lucide-react";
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
      <p className={cn("mt-1.5 text-[13px]", error ? "text-danger-600" : "text-navy-500")}>{error ?? hint ?? `= ${formatMinutes(minutes)}`}</p>
    </div>
  );
}

/** Section card in the student-portal style: blue icon tile, title and short help. */
function Section({ icon, title, subtitle, children }: { icon: ReactNode; title: string; subtitle: string; children: ReactNode }) {
  return (
    <Card>
      <div className="flex items-start gap-3 border-b border-navy-100 px-6 py-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">{icon}</span>
        <div>
          <h2 className="font-display text-base font-semibold text-navy-900">{title}</h2>
          <p className="mt-0.5 text-sm text-navy-500">{subtitle}</p>
        </div>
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
    if (Object.keys(er).length) return;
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
      <PageHeader title="Test settings" description="Questions, time limit, marking, screen lock and free tests for every class and exam." />
      {loading ? (
        <CardSkeleton lines={6} className="max-w-5xl" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        v && (
          <div className="max-w-6xl space-y-6">
            <form onSubmit={save} noValidate className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <div className="space-y-6">
                <Section icon={<ListChecks className="h-5 w-5" />} title="Topic tests" subtitle="Default for every course. A course can have its own rules below.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Questions per test" type="number" min={10} max={200} value={v.totalQuestions} onChange={num("totalQuestions")} error={errors.totalQuestions} icon={<ListChecks className="h-4 w-4" />} hint="10–200" />
                    <DurationInput label="Time limit" minutes={v.durationMinutes} onChange={(m) => set({ durationMinutes: m })} error={errors.durationMinutes} />
                    <Field label="Marks for a correct answer (+)" type="number" min={1} max={10} value={v.marksPerQuestion} onChange={num("marksPerQuestion")} error={errors.marksPerQuestion} icon={<PlusCircle className="h-4 w-4" />} />
                    <Field label="Marks deducted for a wrong answer (−)" type="number" min={0} max={10} value={v.negativeMarks} onChange={num("negativeMarks")} error={errors.negativeMarks} icon={<MinusCircle className="h-4 w-4" />} hint="0 = no negative marking" />
                  </div>
                </Section>

                <Section icon={<FileClock className="h-5 w-5" />} title="Practice tests" subtitle="A test on a whole subject, with questions from all its topics. Shorter when the subject has fewer questions (the time scales with it). Uses the same marking as topic tests.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Questions per practice test" type="number" min={5} max={300} value={v.practiceQuestions} onChange={num("practiceQuestions")} error={errors.practiceQuestions} icon={<ListChecks className="h-4 w-4" />} hint="5–300" />
                    <DurationInput label="Time limit" minutes={v.practiceMinutes} onChange={(m) => set({ practiceMinutes: m })} error={errors.practiceMinutes} />
                  </div>
                </Section>

                <Section icon={<ShieldCheck className="h-5 w-5" />} title="Screen lock & warnings" subtitle="Tests run in full screen. Leaving it (tab or app switch, exiting full screen) gives a warning; with none left, the test is submitted. A course can have its own setting below.">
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
                      hint={v.screenLock ? "0 = submit the first time the student leaves · up to 10" : "Turn the screen lock on to use warnings"}
                    />
                  </div>
                </Section>
              </div>

              <aside className="h-fit space-y-4 lg:sticky lg:top-24">
                <Card className="p-6">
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
                  <p className="mt-3 text-xs text-navy-500">Each subject needs at least {v.totalQuestions} active questions before students can start a topic test there.</p>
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

const OVERRIDE_FIELDS: { k: keyof CourseRuleOverride; label: string }[] = [
  { k: "totalQuestions", label: "Questions" },
  { k: "durationMinutes", label: "Time" },
  { k: "marksPerQuestion", label: "+ Marks" },
  { k: "negativeMarks", label: "− Marks" },
  { k: "practiceQuestions", label: "Practice Q" },
  { k: "practiceMinutes", label: "Practice time" },
  { k: "screenLock", label: "Screen lock" },
  { k: "maxWarnings", label: "Warnings" },
];

function CourseRules({ courses, global, onSaved }: { courses: CourseTestRules[]; global: Global; onSaved: (d: AdminTestRules) => void }) {
  const [tab, setTab] = useState<"class" | "exam">("exam");
  const [editing, setEditing] = useState<string | null>(null);
  const list = useMemo(() => courses.filter((c) => c.type === tab), [courses, tab]);
  const customCount = courses.filter((c) => c.override).length;

  return (
    <Card>
      <CardHeader
        title="Course-wise rules"
        subtitle={`Give a class or entrance exam its own time and marking (e.g. +4 / −1 for JEE, no negative marking for school classes). ${customCount ? `${customCount} course${customCount === 1 ? "" : "s"} customised.` : "All courses use the default rules."}`}
        action={
          <div role="tablist" className="no-hover grid grid-cols-2 rounded-xl border border-navy-100 bg-white p-1 sm:inline-flex">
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
                className={cn("flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition sm:px-3 sm:text-sm", tab === k ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}
              >
                <Icon className={cn("h-4 w-4 shrink-0", tab === k && "text-royal-300")} />
                <span className="min-[400px]:hidden">{short}</span>
                <span className="hidden min-[400px]:inline">{label}</span>
              </button>
            ))}
          </div>
        }
      />
      <CardBody>
        {DEMO_MODE ? (
          <p className="text-sm text-navy-500">Course-wise rules need the live backend.</p>
        ) : !list.length ? (
          <p className="text-sm text-navy-500">No {tab === "exam" ? "entrance exams" : "classes"} yet. Add them in the catalog.</p>
        ) : (
          <ul className="divide-y divide-navy-100">
            {list.map((c) => (
              <CourseRow key={`${c.type}:${c.id}`} course={c} global={global} open={editing === `${c.type}:${c.id}`} onToggle={(o) => setEditing(o ? `${c.type}:${c.id}` : null)} onSaved={onSaved} />
            ))}
          </ul>
        )}
      </CardBody>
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

  const show = (k: keyof CourseRuleOverride) => {
    const value = eff(k);
    if (k === "screenLock") return value ? "On" : "Off";
    if (k === "maxWarnings") return eff("screenLock") ? String(value) : "—";
    return k === "durationMinutes" || k === "practiceMinutes" ? formatMinutes(Number(value)) : String(value);
  };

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
    <li className="py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex min-w-[180px] items-center gap-2">
          <p className="font-semibold text-navy-900">{course.name}</p>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", course.override ? "border border-accent-300 bg-accent-50 text-royal-800" : "bg-navy-50 text-navy-500")}>{course.override ? "Custom" : "Default"}</span>
        </div>
        {/* Phones: two per row, each "label … value" on one line; tablets up: small tiles. */}
        <dl className="grid flex-1 grid-cols-2 gap-1.5 text-xs sm:grid-cols-4 sm:gap-2 xl:grid-cols-8">
          {OVERRIDE_FIELDS.map(({ k, label }) => (
            <div key={k} className={cn("flex min-w-0 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 sm:block", o[k] !== undefined ? "bg-accent-50 ring-1 ring-inset ring-accent-200" : "bg-surface")}>
              <dt className="min-w-0 break-words leading-tight text-navy-500 sm:truncate">{label}</dt>
              <dd className="shrink-0 font-semibold text-navy-900">{show(k)}</dd>
            </div>
          ))}
        </dl>
        <div className="flex shrink-0 gap-2">
          {course.override && !open && (
            <Button size="sm" variant="ghost" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} loading={busy} onClick={() => void send({})}>
              Reset
            </Button>
          )}
          <Button size="sm" variant={open ? "ghost" : "outline"} leftIcon={open ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />} onClick={() => onToggle(!open)}>
            {open ? "Close" : "Edit"}
          </Button>
        </div>
      </div>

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
              <select
                id={`lock-${course.type}-${course.id}`}
                value={draft.screenLock === undefined ? "" : draft.screenLock ? "on" : "off"}
                onChange={(e) => setDraft({ ...draft, screenLock: e.target.value === "" ? undefined : e.target.value === "on" })}
                className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3.5 text-[15px] text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
              >
                <option value="">Default ({global.screenLock ? "On" : "Off"})</option>
                <option value="on">On</option>
                <option value="off">Off (no full screen, no warnings)</option>
              </select>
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
