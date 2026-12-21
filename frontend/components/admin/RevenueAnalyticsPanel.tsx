"use client";

import { useMemo, useState, type ReactNode } from "react";
import { TrendingUp } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { formatPaise, revenueService, type RevenueAnalyticsPoint } from "@/services/revenue.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { byMonth, DEFAULT_RANGE, isoDay, RangeFilter, rangeDates, rangeLabel, type DateRange } from "@/components/dashboard/RangeFilter";
import { cn } from "@/utils/cn";

/**
 * Revenue graph (verified payments), day by day (all time: month by month). One Filters button picks
 * the range: today, the last 7 / 14 / 30 days, this month, all time, or custom dates (the same filter
 * as the review chart).
 */
export function RevenueAnalyticsPanel({
  title = "Revenue",
  refreshSignal = 0,
  rightLink,
}: {
  title?: string;
  refreshSignal?: number;
  rightLink?: ReactNode;
}) {
  const today = isoDay(new Date());
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);
  const [hovered, setHovered] = useState<RevenueAnalyticsPoint | null>(null);

  // The first year with payments: where "All time" starts (this year until the first answer).
  const [firstYear, setFirstYear] = useState(Number(today.slice(0, 4)));
  const [from, to] = rangeDates(range, today, `${firstYear}-01-01`);
  const monthly = byMonth(range);
  const { data, loading, error, reload } = useAsync(
    () =>
      revenueService.analytics({ preset: "custom", granularity: monthly ? "monthly" : "daily", from, to }).then((d) => {
        const first = Math.min(Number(today.slice(0, 4)), ...d.availableYears);
        if (first !== firstYear) setFirstYear(first);
        return d;
      }),
    [from, to, monthly, refreshSignal],
  );
  const period = rangeLabel(range, today);
  const payments = data?.periodTotals.transactions ?? 0;

  const points = data?.series ?? [];
  const maxVal = useMemo(() => {
    const raw = Math.max(0, ...points.map((p) => p.revenuePaise));
    return raw > 0 ? Math.ceil(raw * 1.12) : 10000;
  }, [points]);
  const activeHover = (hovered && points.find((p) => p.key === hovered.key)) ?? points.findLast((p) => p.revenuePaise > 0) ?? points[points.length - 1] ?? null;

  return (
    <Card className="flex h-full min-w-0 flex-col overflow-hidden">
      <CardHeader title={title} subtitle="Verified payments only" action={rightLink} />

      <div className="flex items-start justify-between gap-3 px-3 pt-3 sm:px-5">
        <div className="min-w-0">
          <p className="break-words text-[12.5px] text-navy-500">
            {period}
            {data && ` · ${payments} ${payments === 1 ? "payment" : "payments"}`}
          </p>
          <p className={cn("mt-0.5 font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-navy-900 tabular-nums transition-opacity", loading && data && "opacity-40")}>
            {data ? formatPaise(data.periodTotals.revenuePaise) : "—"}
          </p>
        </div>
        <RangeFilter value={range} onChange={setRange} today={today} minDate={`${firstYear}-01-01`} />
      </div>

      <CardBody className="flex-1 pt-3">
        {loading && !data ? (
          <CardSkeleton label="Loading revenue…" lines={5} className="border-0 shadow-none" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : points.length === 0 ? (
          <EmptyState icon={<TrendingUp className="h-5 w-5" />} title="No payments in this period" description="Pick another range from Filters." />
        ) : (
          <div className="space-y-3">
            {activeHover && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-xs">
                <span className="font-semibold text-navy-900">{activeHover.label}</span>
                <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-royal-700">
                  <span className="h-2.5 w-2.5 rounded-sm bg-royal-600" />
                  {formatPaise(activeHover.revenuePaise)} · {activeHover.transactions} {activeHover.transactions === 1 ? "payment" : "payments"}
                </span>
              </div>
            )}

            <div className="flex gap-3">
              <div className="hidden h-44 flex-col justify-between pb-1 pt-3 text-right text-[11px] font-medium tabular-nums text-navy-400 sm:flex">
                <span>{formatPaise(maxVal)}</span>
                <span>{formatPaise(Math.round(maxVal / 2))}</span>
                <span>₹0</span>
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <div className="relative flex h-44 items-end gap-px border-b sm:gap-1 border-navy-100 px-1 pt-3">
                  <div className="pointer-events-none absolute inset-x-0 top-3 border-t border-dashed border-navy-100" aria-hidden />
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-navy-100" aria-hidden />
                  {points.map((pt) => {
                    const pct = Math.max(pt.revenuePaise > 0 ? 5 : 0, Math.round((pt.revenuePaise / maxVal) * 100));
                    const focused = activeHover?.key === pt.key;
                    return (
                      <div
                        key={pt.key}
                        onMouseEnter={() => setHovered(pt)}
                        onFocus={() => setHovered(pt)}
                        onClick={() => setHovered(pt)}
                        tabIndex={0}
                        title={`${pt.label}: ${formatPaise(pt.revenuePaise)} (${pt.transactions} payments)`}
                        className="group relative z-10 flex h-full min-w-0 flex-1 cursor-pointer items-end justify-center outline-none"
                      >
                        <div
                          className={cn(
                            "w-full max-w-[26px] rounded-t transition-all",
                            pt.revenuePaise > 0 ? (focused ? "bg-royal-700 ring-2 ring-royal-200" : "bg-royal-500 group-hover:bg-royal-600") : "bg-navy-100",
                          )}
                          style={{ height: pt.revenuePaise > 0 ? `${pct}%` : "2px" }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between gap-2 px-1 text-[11px] font-medium text-navy-400">
                  <span>{points[0]?.label}</span>
                  {points.length > 4 && <span>{points[Math.floor(points.length / 2)]?.label}</span>}
                  {points.length > 1 && <span>{points[points.length - 1]?.label}</span>}
                </div>
              </div>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
