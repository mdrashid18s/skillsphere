"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Clock, ListChecks, MinusCircle, PlusCircle } from "lucide-react";
import type { TestSummaryConfig } from "@/types/test";
import { ApiError } from "@/types/api";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { DEMO_MODE } from "@/utils/config";

export default function TestSettingsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => adminService.testRules(), []);
  const [v, setV] = useState<TestSummaryConfig | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof TestSummaryConfig, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setV(data);
  }, [data]);

  const num = (k: keyof TestSummaryConfig) => (e: React.ChangeEvent<HTMLInputElement>) => v && setV({ ...v, [k]: Number(e.target.value) });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!v) return;
    const er: typeof errors = {};
    if (!(v.totalQuestions >= 10 && v.totalQuestions <= 100)) er.totalQuestions = "Between 10 and 100.";
    if (!(v.durationMinutes >= 10 && v.durationMinutes <= 240)) er.durationMinutes = "Between 10 and 240 minutes.";
    if (!(v.marksPerQuestion >= 1 && v.marksPerQuestion <= 10)) er.marksPerQuestion = "Between 1 and 10.";
    if (!(v.negativeMarks >= 0 && v.negativeMarks <= v.marksPerQuestion)) er.negativeMarks = "0 up to the marks for a correct answer.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      setV(await adminService.updateTestRules(v));
      toast.success("Test settings saved", DEMO_MODE ? "Demo mode: saved in this browser." : "New tests use these settings. Tests already running are not affected.");
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.errors).length) setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, m]) => [k, m[0]])));
      else toast.error("Couldn’t save settings", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const perQuestion = v ? Math.round(((v.durationMinutes * 60) / Math.max(1, v.totalQuestions)) * 10) / 10 : 0;

  return (
    <RequirePermission perm="tests.configure">
      <PageHeader title="Test settings" description="Rules for every new test: number of questions, time limit and marking scheme." />
      {loading ? (
        <CardSkeleton lines={5} className="max-w-3xl" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        v && (
          <div className="grid max-w-5xl gap-6 lg:grid-cols-[1fr_320px]">
            <Card>
              <CardHeader title="Test rules" subtitle="Changes apply to tests started from now on." />
              <CardBody>
                <form onSubmit={save} noValidate className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Questions per test" type="number" min={10} max={100} value={v.totalQuestions} onChange={num("totalQuestions")} error={errors.totalQuestions} icon={<ListChecks className="h-4 w-4" />} hint="10–100" />
                    <Field label="Time limit (minutes)" type="number" min={10} max={240} value={v.durationMinutes} onChange={num("durationMinutes")} error={errors.durationMinutes} icon={<Clock className="h-4 w-4" />} hint="10–240" />
                    <Field label="Marks for a correct answer" type="number" min={1} max={10} value={v.marksPerQuestion} onChange={num("marksPerQuestion")} error={errors.marksPerQuestion} icon={<PlusCircle className="h-4 w-4" />} />
                    <Field label="Marks deducted for a wrong answer" type="number" min={0} max={10} value={v.negativeMarks} onChange={num("negativeMarks")} error={errors.negativeMarks} icon={<MinusCircle className="h-4 w-4" />} hint="0 = no negative marking" />
                  </div>
                  <Button type="submit" loading={saving}>
                    Save settings
                  </Button>
                </form>
              </CardBody>
            </Card>

            <Card className="h-fit border-navy-900 bg-navy-900 p-6 text-white">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-300">Students will see</p>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between border-b border-white/10 pb-3 last:border-0 last:pb-0">
                  <dt className="text-navy-300">Questions</dt>
                  <dd className="font-semibold text-white">{v.totalQuestions}</dd>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-3 last:border-0 last:pb-0">
                  <dt className="text-navy-300">Duration</dt>
                  <dd className="font-semibold text-white">{v.durationMinutes} min</dd>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-3 last:border-0 last:pb-0">
                  <dt className="text-navy-300">Marking</dt>
                  <dd className="font-semibold text-white">
                    +{v.marksPerQuestion} / −{v.negativeMarks}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-3 last:border-0 last:pb-0">
                  <dt className="text-navy-300">Maximum score</dt>
                  <dd className="font-semibold text-white">{v.totalQuestions * v.marksPerQuestion}</dd>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-3 last:border-0 last:pb-0">
                  <dt className="text-navy-300">Time per question</dt>
                  <dd className="font-semibold text-white">~{perQuestion} s</dd>
                </div>
              </dl>
              <p className="mt-5 text-xs text-navy-300">Each subject needs at least {v.totalQuestions} active questions for a class or exam before students can start a test there.</p>
            </Card>
          </div>
        )
      )}
    </RequirePermission>
  );
}
