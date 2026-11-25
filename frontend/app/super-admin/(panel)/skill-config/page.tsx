"use client";

import { useEffect, useState } from "react";
import type { SkillComponentWeights } from "@/types/skill";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

const LABELS: Record<keyof SkillComponentWeights, { title: string; desc: string }> = {
  difficulty: { title: "Difficulty-weighted correctness", desc: "Correct answers weighted easy 1×, medium 1.5×, hard 2.2×." },
  accuracy: { title: "Accuracy", desc: "Correct ÷ attempted." },
  consistency: { title: "Consistency", desc: "1 − (std. dev. of last 5 accuracies ÷ 50)." },
  speed: { title: "Pace", desc: "72 s target ÷ average seconds per attempted question, capped at 1." },
};

export default function SkillConfigPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminService.skillWeights(), []);
  const [w, setW] = useState<SkillComponentWeights | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setW(data);
  }, [data]);

  const total = w ? Math.round((w.accuracy + w.difficulty + w.consistency + w.speed) * 100) : 0;

  const save = async () => {
    if (!w || total !== 100) return;
    setSaving(true);
    try {
      await adminService.updateSkillWeights(w);
      toast.success("Skill score weights saved", "New results will use these weights.");
    } catch (e) {
      toast.error("Couldn’t save weights", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <RequirePermission perm="skill.configure">
      <PageHeader title="Skill score configuration" description="Adjust how each component contributes to a test’s skill score (0–1000)." />
      {loading ? (
        <CardSkeleton lines={6} />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        w && (
          <Card className="max-w-3xl">
            <CardHeader title="Component weights" subtitle="Weights must add up to 100%." />
            <CardBody className="space-y-6">
              {(Object.keys(LABELS) as (keyof SkillComponentWeights)[]).map((k) => (
                <div key={k}>
                  <div className="flex items-baseline justify-between gap-4">
                    <label htmlFor={`w-${k}`} className="font-semibold text-navy-900">
                      {LABELS[k].title}
                    </label>
                    <span className="font-display text-lg font-bold tabular-nums text-navy-900">{Math.round(w[k] * 100)}%</span>
                  </div>
                  <p className="text-sm text-navy-500">{LABELS[k].desc}</p>
                  <input id={`w-${k}`} type="range" min={0} max={100} step={5} value={Math.round(w[k] * 100)} onChange={(e) => setW({ ...w, [k]: Number(e.target.value) / 100 })} className="mt-3 w-full accent-primary-700" />
                </div>
              ))}
              <div className={cn("flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium", total === 100 ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")} role="status">
                <span>Total</span>
                <span className="tabular-nums">{total}% {total === 100 ? "✓" : "— must equal 100%"}</span>
              </div>
              <p className="text-xs text-navy-500">Overall score = 70% previous overall + 30% latest test score. Changes don’t rewrite past results.</p>
              <Button onClick={save} loading={saving} disabled={total !== 100}>
                Save weights
              </Button>
            </CardBody>
          </Card>
        )
      )}
    </RequirePermission>
  );
}
