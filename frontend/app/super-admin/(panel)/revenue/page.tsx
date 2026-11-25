"use client";

import { IndianRupee } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminReportsService } from "@/services/extras.service";
import { inr } from "@/services/subscription.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { BarList } from "@/components/charts/BarList";

function Stat({ label, value, note, dark }: { label: string; value: string; note?: string; dark?: boolean }) {
  return (
    <div className={dark ? "rounded-2xl bg-navy-900 p-5 text-white shadow-card" : "rounded-2xl border border-navy-100 bg-white p-5 shadow-card"}>
      <p className={dark ? "text-xs font-semibold uppercase tracking-wider text-accent-300" : "text-xs font-semibold uppercase tracking-wider text-navy-400"}>{label}</p>
      <p className={dark ? "mt-1 font-display text-2xl font-bold tabular-nums" : "mt-1 font-display text-2xl font-bold tabular-nums text-navy-900"}>{value}</p>
      {note && <p className={dark ? "mt-1 text-xs text-navy-300" : "mt-1 text-xs text-navy-500"}>{note}</p>}
    </div>
  );
}

/** Packages sold: totals, the last 12 months and the best-selling packages. */
export default function RevenuePage() {
  const { data, loading, error, reload } = useAsync(() => adminReportsService.revenue(), []);
  const top = data?.byPlan.slice(0, 10) ?? [];
  const maxPlan = Math.max(1, ...top.map((p) => p.amount));

  return (
    <RequirePermission perm="subscriptions.manage">
      <PageHeader title="Revenue" description="Money from test packages: approved and paid-online packages. Pending requests are shown separately." />
      {loading ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} lines={2} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load revenue."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat dark label="This month" value={inr(data.totals.thisMonth)} note={`Last 30 days: ${inr(data.totals.last30Days)}`} />
            <Stat label="All time" value={inr(data.totals.allTime)} note={`${data.totals.packagesSold} packages sold${data.totals.refunded ? ` · ${inr(data.totals.refunded)} refunded` : ""}`} />
            <Stat label="Paid online / manual" value={`${inr(data.totals.online)} / ${inr(data.totals.manual)}`} note="Razorpay vs approved by admin" />
            <Stat label="Pending requests" value={String(data.totals.pendingCount)} note={`Worth ${inr(data.totals.pendingAmount)} once approved`} />
          </div>

          <Card>
            <CardHeader title="Last 12 months" subtitle="Revenue by the month the package started" />
            <CardBody>
              {data.totals.packagesSold ? (
                <ColumnChart ariaLabel="Revenue per month" data={data.byMonth.map((m) => ({ label: m.label, value: m.amount }))} format={(v) => inr(Math.round(v))} height={220} />
              ) : (
                <EmptyState icon={<IndianRupee className="h-5 w-5" />} title="No packages sold yet" description="Approved and paid packages will show here." />
              )}
            </CardBody>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardHeader title="Top packages" subtitle="By revenue, all time" />
              <CardBody>
                {top.length ? (
                  <BarList items={top.map((p) => ({ label: p.plan, value: p.amount, max: maxPlan, meta: `${p.count} sold` }))} format={(v) => inr(Math.round(v))} />
                ) : (
                  <p className="text-sm text-navy-500">Nothing sold yet.</p>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="By track" subtitle="Class packages vs entrance exam packages" />
              <CardBody>
                <BarList
                  items={[
                    { label: "Entrance exams", value: data.totals.byTrack.entrance, max: Math.max(1, data.totals.allTime) },
                    { label: "Classes 1–12", value: data.totals.byTrack.class, max: Math.max(1, data.totals.allTime) },
                  ]}
                  format={(v) => inr(Math.round(v))}
                />
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </RequirePermission>
  );
}
