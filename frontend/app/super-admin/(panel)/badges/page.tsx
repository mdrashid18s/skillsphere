"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Save } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminBadgeService, type BadgeAdminData, type BadgeRules } from "@/services/badge.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PointBands, SwitchRow, TierTable, WhoEarns, check, withStarts } from "@/components/admin/BadgeRulesEditor";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { ApiError } from "@/types/api";

/** Admin: points & badges rules — who earns points, points per test, badge levels — and recalculating everyone. */export default function AdminBadgesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload, setData } = useAsync(() => adminBadgeService.get(), []);
  const [form, setForm] = useState<BadgeRules | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "reset" | "recalc" | null>(null);

  useEffect(() => {
    if (data) setForm(data.rules);
  }, [data]);

  const dirty = useMemo(() => !!form && !!data && JSON.stringify(form) !== JSON.stringify(data.rules), [form, data]);
  const set = (patch: Partial<BadgeRules>) => form && setForm(withStarts({ ...form, ...patch }));

  const run = async (kind: "save" | "reset" | "recalc", call: () => Promise<BadgeAdminData>, done: (d: BadgeAdminData) => void) => {
    setBusy(kind);
    try {
      const d = await call();
      setData(d);
      setForm(d.rules);
      setErrors({});
      done(d);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]])));
      }
      toast.error("Couldn’t save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    if (!form) return;
    const er = check(form);
    setErrors(er);
    if (Object.keys(er).length) {
      toast.error("Please fix the highlighted fields");
      return;
    }
    void run("save", () => adminBadgeService.save(form), () => toast.success("Points & badges saved", "New tests use these rules now. Use Recalculate to apply them to past tests."));
  };

  const reset = async () => {
    const ok = await confirm({ title: "Go back to the default rules?", message: "Points per test, badge levels and who earns points go back to the original Skills Sphere rules.", confirmLabel: "Use defaults", tone: "danger", icon: "warning" });
    if (ok) void run("reset", () => adminBadgeService.reset(), () => toast.success("Default rules restored"));
  };

  const recalculate = async () => {
    const ok = await confirm({
      title: "Recalculate every student?",
      message: "Past tests are checked again with the saved rules: tests that now earn points are added, and every student’s points and badge are rebuilt. No celebration is shown for old tests.",
      confirmLabel: "Recalculate",
      icon: "question",
    });
    if (ok)
      void run("recalc", () => adminBadgeService.recalculate(), (d) =>
        toast.success("Recalculated", d.recalculated ? `${d.recalculated.students} students checked; ${d.recalculated.awarded} past tests newly awarded.` : undefined),
      );
  };

  return (
    <RequirePermission perm="badges">
      <PageHeader
        title="Points & Badges"
        description="Who earns points, how many points a test earns, and the badge levels from Bronze to Grand Master."
        action={
          form && (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap max-sm:[&>button:last-child]:col-span-2">
              <Button variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />} loading={busy === "reset"} disabled={!!busy} onClick={() => void reset()}>
                Defaults
              </Button>
              <Button
                variant="outline"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                loading={busy === "recalc"}
                disabled={!!busy || dirty}
                title={dirty ? "Save your changes first" : "Apply the saved rules to every past test"}
                onClick={() => void recalculate()}
              >
                Recalculate
              </Button>
              <Button leftIcon={<Save className="h-4 w-4" />} loading={busy === "save"} disabled={!!busy || !dirty} onClick={save}>
                Save changes
              </Button>
            </div>
          )
        }
      />

      {loading || (!form && !error) ? (
        <CardSkeleton lines={8} />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        form &&
        data && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: "Students with points", value: data.stats.studentsWithPoints },
                { label: "Points awarded", value: data.stats.pointsAwarded },
                { label: "Tests counted", value: data.stats.testsCounted },
              ].map((s) => (
                <div key={s.label} className="min-w-0 rounded-2xl border border-navy-100 bg-white px-3 py-3 sm:px-4 sm:py-3.5">
                  <p className="break-words text-[11px] font-medium leading-tight text-navy-500 sm:text-xs">{s.label}</p>
                  <p className="mt-1 text-xl font-bold sm:text-2xl tabular-nums text-navy-900">{s.value.toLocaleString("en-IN")}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <div className="space-y-6">
                <Card>
                  <CardHeader title="System" subtitle="Switch the whole points & badges system on or off." />
                  <CardBody>
                    <SwitchRow
                      title={form.enabled ? "Points & badges are on" : "Points & badges are off"}
                      hint="When off, no test earns points and students don’t see badges anywhere (dashboard, profile, leaderboard). Points already earned are kept."
                      checked={form.enabled}
                      onChange={(v) => set({ enabled: v })}
                    />
                  </CardBody>
                </Card>

                <WhoEarns form={form} data={data} set={set} />
              </div>

              <div className="space-y-6">
                <PointBands bands={form.points} errors={errors} onChange={(points) => set({ points })} />
                <TierTable form={form} data={data} errors={errors} set={set} />
              </div>
            </div>

            {dirty && (
              <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur">
                <p className="text-sm text-navy-700">You have unsaved changes.</p>
                <div className="flex gap-2">
                  <Button variant="outline" disabled={!!busy} onClick={() => { setForm(data.rules); setErrors({}); }}>
                    Discard
                  </Button>
                  <Button leftIcon={<Save className="h-4 w-4" />} loading={busy === "save"} disabled={!!busy} onClick={save}>
                    Save changes
                  </Button>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </RequirePermission>
  );
}
