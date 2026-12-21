"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Activity, ArrowDown, ArrowUp, Minus, PauseCircle } from "lucide-react";
import type { AdaptiveEngineConfig, DifficultyScopeStats } from "@/types/adaptive";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { cn } from "@/utils/cn";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

const REC = {
  increase: { tone: "violet", icon: ArrowUp, label: "Harder" },
  decrease: { tone: "accent", icon: ArrowDown, label: "Easier" },
  hold: { tone: "neutral", icon: Minus, label: "Hold" },
  insufficient_data: { tone: "warning", icon: PauseCircle, label: "Not enough data" },
} as const;

function MixBar({ mix }: { mix: DifficultyScopeStats["distribution"] }) {
  const seg = [
    { k: "Easy", v: mix.easy, c: "#059669" },
    { k: "Medium", v: mix.medium, c: "#d97706" },
    { k: "Hard", v: mix.hard, c: "#dc2626" },
  ];
  return (
    <div className="w-40">
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full">
        {seg.map((s) => (
          <span key={s.k} style={{ width: `${s.v * 100}%`, backgroundColor: s.c }} title={`${s.k} ${Math.round(s.v * 100)}%`} />
        ))}
      </div>
      <p className="mt-1 text-[11px] tabular-nums text-navy-500">
        {seg.map((s) => `${s.k[0]} ${Math.round(s.v * 100)}%`).join(" · ")}
      </p>
    </div>
  );
}

/** Phones/tablets: one scope as a card — correct-% ring, topic name, class · answers · students, next mix and decision. */
function ScopeCard({ r }: { r: DifficultyScopeStats }) {
  const parts = r.scopeLabel.split(" · ").map((p) => p.trim()).filter(Boolean);
  const name = parts[parts.length - 1] ?? r.scopeLabel;
  const m = REC[r.recommendation];
  const mix = [
    { k: "E", v: r.distribution.easy, c: "#059669" },
    { k: "M", v: r.distribution.medium, c: "#d97706" },
    { k: "H", v: r.distribution.hard, c: "#dc2626" },
  ];
  const sub = [parts.length > 1 ? parts[0] : null, `${r.sampleSize.toLocaleString("en-IN")} answers`, `${r.uniqueStudents} ${r.uniqueStudents === 1 ? "student" : "students"}`].filter(Boolean);
  return (
    <div>
      <div className="flex items-center gap-3">
        <ScoreRing value={Math.round(r.correctRate * 100)} size={52} stroke={5} animated={false} format={(v) => `${Math.round(v)}%`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-5 text-navy-900" title={r.scopeLabel}>
              {name}
            </p>
            <span title={m.label} aria-label={m.label} className={cn("icon-chip -mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg", DECISION_TONE[r.recommendation])}>
              <m.icon className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-0.5 text-[12px] leading-[1.35] text-navy-500 min-[360px]:text-[12.5px]">{sub.join(" · ")}</p>
        </div>
      </div>
      <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full bg-navy-100">
        {mix.map((s) => (
          <span key={s.k} style={{ width: `${s.v * 100}%`, backgroundColor: s.c }} />
        ))}
      </div>
      <p className="mt-1.5 text-[12px] tabular-nums text-navy-500">
        Next: {mix.map((s) => `${s.k} ${Math.round(s.v * 100)}`).join(" · ")}
      </p>
    </div>
  );
}

const DECISION_TONE: Record<DifficultyScopeStats["recommendation"], string> = {
  increase: "tone-violet",
  decrease: "tone-info",
  hold: "tone-slate",
  insufficient_data: "tone-warning",
};

export default function AdminAdaptivePage() {
  const toast = useToast();
  const stats = useAsync(() => adminService.adaptiveStats(), []);
  const cfg = useAsync(() => adminService.adaptiveConfig(), []);
  const [form, setForm] = useState<AdaptiveEngineConfig | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (cfg.data) setForm(cfg.data);
  }, [cfg.data]);

  const num = (k: keyof AdaptiveEngineConfig) => (e: React.ChangeEvent<HTMLInputElement>) => form && setForm({ ...form, [k]: Number(e.target.value) });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const er: Record<string, string> = {};
    if (form.minSampleSize < 30) er.minSampleSize = "Use at least 30 answers.";
    if (form.minUniqueStudents < 5) er.minUniqueStudents = "Use at least 5 students.";
    if (!(form.increaseThreshold > form.decreaseThreshold)) er.increaseThreshold = "Must be greater than the decrease threshold.";
    if (form.increaseThreshold > 1 || form.decreaseThreshold < 0) er.decreaseThreshold = "Thresholds are fractions between 0 and 1.";
    if (form.maxStep <= 0 || form.maxStep > 0.3) er.maxStep = "Between 0.01 and 0.30.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      await adminService.updateAdaptiveConfig(form);
      toast.success("Adaptive settings saved", "They apply at the next recalculation.");
      stats.reload();
    } catch (err) {
      toast.error("Couldn’t save settings", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequirePermission perm="adaptive">
      <PageHeader title="Adaptive engine" description="Topic difficulty stats and rules." />
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card className="max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none">
          <CardHeader className="max-lg:px-0 max-lg:pt-0 max-sm:px-0 max-sm:pt-0" title="Scope monitor" subtitle="Changes happen only after the minimum sample is reached" />
          <CardBody className="px-0 pb-0 sm:px-0 sm:pb-0">
            {stats.loading ? (
              <CardSkeleton label="Loading settings…" lines={6} className="border-0 shadow-none" />
            ) : stats.error ? (
              <div className="p-4">
                <ErrorState message={stats.error.message} onRetry={stats.reload} />
              </div>
            ) : (
              <DataTable
                rows={stats.data ?? []}
                rowKey={(r) => r.scopeKey}
                pageSize={10}
                renderCard={(r) => <ScopeCard r={r} />}
                empty={<EmptyState icon={<Activity className="h-5 w-5" />} title="No statistics yet" description="Stats appear once students start submitting tests." />}
                columns={[
                  { key: "scope", header: "Scope", className: "max-w-[280px]", cell: (r) => <span className="line-clamp-2 font-medium text-navy-900">{r.scopeLabel}</span> },
                  { key: "n", header: "Answers", align: "right", cell: (r) => r.sampleSize.toLocaleString("en-IN") },
                  { key: "u", header: "Students", align: "right", cell: (r) => r.uniqueStudents },
                  { key: "rate", header: "Correct", align: "right", cell: (r) => `${Math.round(r.correctRate * 100)}%` },
                  { key: "mix", header: "Next mix", cell: (r) => <MixBar mix={r.distribution} /> },
                  {
                    key: "rec",
                    header: "Decision",
                    cell: (r) => {
                      const m = REC[r.recommendation];
                      return (
                        <Badge tone={m.tone} icon={<m.icon className="h-3 w-3" />}>
                          {m.label}
                        </Badge>
                      );
                    },
                  },
                ]}
              />
            )}
          </CardBody>
        </Card>

        <Card className="h-fit">
          <CardHeader title="Engine settings" subtitle={`Strategy: ${form?.strategy ?? "…"} (IRT strategies plug in later)`} />
          <CardBody>
            {!form ? (
              <CardSkeleton label="Loading…" lines={5} className="border-0 p-0 shadow-none" />
            ) : (
              <form onSubmit={save} noValidate className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Min. answers" type="number" value={form.minSampleSize} onChange={num("minSampleSize")} error={errors.minSampleSize} />
                  <Field label="Min. students" type="number" value={form.minUniqueStudents} onChange={num("minUniqueStudents")} error={errors.minUniqueStudents} />
                  <Field label="Harder above" type="number" step="0.01" value={form.increaseThreshold} onChange={num("increaseThreshold")} error={errors.increaseThreshold} hint="Correct rate (0–1)" />
                  <Field label="Easier below" type="number" step="0.01" value={form.decreaseThreshold} onChange={num("decreaseThreshold")} error={errors.decreaseThreshold} hint="Correct rate (0–1)" />
                  <Field label="Max step" type="number" step="0.01" value={form.maxStep} onChange={num("maxStep")} error={errors.maxStep} hint="Share moved per run" />
                  <Field label="Window (days)" type="number" value={form.windowDays} onChange={num("windowDays")} />
                </div>
                <Field label="Personal weight" type="number" step="0.05" value={form.personalWeight} onChange={num("personalWeight")} hint="How much a student’s own mastery shifts their paper (0–1)" />
                <Button type="submit" loading={saving} className="w-full">
                  Save settings
                </Button>
              </form>
            )}
          </CardBody>
        </Card>
      </div>
    </RequirePermission>
  );
}
