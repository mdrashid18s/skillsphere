"use client";

import { useEffect, useMemo, useState } from "react";
import { Save } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminBadgeService, type BadgeAdminData, type BadgeRules } from "@/services/badge.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PointBands, SwitchRow, TierTable, WhoEarns, check, withStarts } from "@/components/admin/BadgeRulesEditor";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/types/api";

/** Admin: points & badges rules — who earns points, points per test, badge levels. */
export default function AdminBadgesPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => adminBadgeService.get(), []);
  const [form, setForm] = useState<BadgeRules | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | null>(null);

  useEffect(() => {
    if (data) setForm(data.rules);
  }, [data]);

  const dirty = useMemo(() => !!form && !!data && JSON.stringify(form) !== JSON.stringify(data.rules), [form, data]);
  const set = (patch: Partial<BadgeRules>) => form && setForm(withStarts({ ...form, ...patch }));

  const run = async (kind: "save", call: () => Promise<BadgeAdminData>, done: (d: BadgeAdminData) => void) => {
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
    void run("save", () => adminBadgeService.save(form), () => toast.success("Points & badges saved", "New tests use these rules now."));
  };

  return (
    <RequirePermission perm="badges">
      <PageHeader
        title="Points & Badges"
        description="Points rules and badge levels."
        action={
          form && (
            <Button className="h-10 w-10 px-0" leftIcon={<Save />} loading={busy === "save"} disabled={!!busy || !dirty} onClick={save} title="Save changes" aria-label="Save changes" />
          )
        }
      />

      {loading || (!form && !error) ? (
        <CardSkeleton label="Loading badges…" lines={8} />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        form &&
        data && (
          <div className="space-y-4">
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

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="space-y-4">
                <Card>
                  <CardHeader title="System" subtitle="Turn points & badges on or off." />
                  <CardBody>
                    <SwitchRow
                      title={form.enabled ? "Points & badges are on" : "Points & badges are off"}
                      hint="Off hides all badges."
                      checked={form.enabled}
                      onChange={(v) => set({ enabled: v })}
                    />
                  </CardBody>
                </Card>

                <WhoEarns form={form} data={data} set={set} />
              </div>

              <div className="space-y-4">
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
