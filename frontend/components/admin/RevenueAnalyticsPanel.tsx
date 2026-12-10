"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CalendarRange, TrendingUp, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { formatPaise, revenueService, type RevenueAnalyticsPoint } from "@/services/revenue.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const control =
  "h-9 rounded-xl border border-navy-200 bg-white px-3 text-xs font-semibold text-navy-800 focus:border-royal-400 focus:outline-none focus:ring-2 focus:ring-royal-100";

/**
 * Revenue graph (verified payments). Opens on the current year and month (day by day); "All months"
 * shows the year month by month; or a custom date range.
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
  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonth = pad(now.getMonth() + 1);
  // Opens on the current year and month; month "" is the whole year.
  const [year, setYear] = useState<number>(thisYear);
  const [month, setMonth] = useState(thisMonth);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [hovered, setHovered] = useState<RevenueAnalyticsPoint | null>(null);

  const range = custom && from && to ? { from: from <= to ? from : to, to: from <= to ? to : from } : null;
  const { data, loading, error, reload } = useAsync(
    () =>
      revenueService.analytics(
        range
          ? { preset: "custom", granularity: "daily", ...range }
          : month
            ? { month: `${year}-${month}`, granularity: "daily" }
            : { preset: "this_year", year, granularity: "monthly" },
      ),
    [range?.from, range?.to, year, month, refreshSignal],
  );

  const years = data?.availableYears?.length ? data.availableYears : [thisYear, thisYear - 1];
  // In the current year only the months so far.
  const months = MONTHS.map((label, i) => ({ value: pad(i + 1), label })).filter((_, i) => year !== thisYear || i <= now.getMonth());
  const filtered = custom || year !== thisYear || month !== thisMonth;

  const points = data?.series ?? [];
  const maxVal = useMemo(() => {
    const raw = Math.max(0, ...points.map((p) => p.revenuePaise));
    return raw > 0 ? Math.ceil(raw * 1.12) : 10000;
  }, [points]);
  const activeHover = (hovered && points.find((p) => p.key === hovered.key)) ?? points.findLast((p) => p.revenuePaise > 0) ?? points[points.length - 1] ?? null;

  const reset = () => {
    setYear(thisYear);
    setMonth(thisMonth);
    setCustom(false);
    setFrom("");
    setTo("");
  };

  return (
    <Card className="flex h-full min-w-0 flex-col overflow-hidden">
      <CardHeader
        title={title}
        subtitle={data ? `${data.from} to ${data.to} · ${data.periodTotals.transactions} verified ${data.periodTotals.transactions === 1 ? "payment" : "payments"}` : "Verified payments (pending and failed left out)"}
        action={rightLink}
      />

      <div className="flex flex-wrap items-center gap-2 border-y border-navy-100 bg-surface/70 px-5 py-3 sm:px-6">
        {custom ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <CalendarRange className="h-4 w-4 text-navy-400" />
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className={control} />
            <span className="text-xs text-navy-400">to</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" className={control} />
          </div>
        ) : (
          <>
            <select
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
                setMonth("");
              }}
              aria-label="Year"
              className={control}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" className={control}>
              <option value="">All months</option>
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label} {year}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCustom(true)}
              className={cn(control, "inline-flex items-center gap-1.5 text-navy-600 hover:text-navy-900")}
            >
              <CalendarRange className="h-3.5 w-3.5" /> Custom date
            </button>
          </>
        )}
        {filtered && (
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-navy-500 hover:bg-white hover:text-navy-900">
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
        {data && <span className="ml-auto font-display text-lg font-bold tabular-nums text-navy-900">{formatPaise(data.periodTotals.revenuePaise)}</span>}
      </div>

      <CardBody className="flex-1 pt-4">
        {custom && !range ? (
          <p className="rounded-xl bg-surface px-4 py-10 text-center text-sm text-navy-500">Choose a start and an end date.</p>
        ) : loading && !data ? (
          <CardSkeleton lines={5} className="border-0 shadow-none" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : points.length === 0 ? (
          <EmptyState icon={<TrendingUp className="h-5 w-5" />} title="No payments in this period" description="Choose another year, month or dates." />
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
