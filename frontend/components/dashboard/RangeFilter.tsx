"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, SlidersHorizontal } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { cn } from "@/utils/cn";

/** A chart's time range: today, the last N days, this month, all time (month by month), or any dates (at most 92 days apart). */
export type DateRange = { kind: "today" } | { kind: "days"; days: 7 | 14 | 30 } | { kind: "month" } | { kind: "all" } | { kind: "custom"; from: string; to: string };
export const DEFAULT_RANGE: DateRange = { kind: "days", days: 14 };
const MAX_SPAN_DAYS = 92;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A local date as "YYYY-MM-DD". */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return isoDay(d);
};
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86_400_000);
const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const sameRange = (a: DateRange, b: DateRange) => JSON.stringify(a) === JSON.stringify(b);

/** First and last day ("YYYY-MM-DD") of a range; all time starts on `firstDay`. */
export function rangeDates(r: DateRange, today: string, firstDay: string): [string, string] {
  if (r.kind === "today") return [today, today];
  if (r.kind === "days") return [addDays(today, -(r.days - 1)), today];
  if (r.kind === "month") return [`${today.slice(0, 7)}-01`, today];
  if (r.kind === "all") return [firstDay < today ? firstDay : today, today];
  return [r.from, r.to];
}

/** All time is shown month by month; every other range day by day. */
export const byMonth = (r: DateRange) => r.kind === "all";

/** "Today", "Last 14 days", "Dec 2026", "All time", or "1 Nov – 30 Nov" (with the year when it is not this year). */
export function rangeLabel(r: DateRange, today: string): string {
  if (r.kind === "today") return "Today";
  if (r.kind === "all") return "All time";
  if (r.kind === "days") return `Last ${r.days} days`;
  if (r.kind === "month") return `${MONTHS[Number(today.slice(5, 7)) - 1]} ${today.slice(0, 4)}`;
  const withYear = r.from.slice(0, 4) !== today.slice(0, 4) || r.to.slice(0, 4) !== today.slice(0, 4);
  const one = (iso: string) => `${dayMonth(iso)}${withYear ? ` ${iso.slice(0, 4)}` : ""}`;
  return r.from === r.to ? one(r.from) : `${one(r.from)} – ${one(r.to)}`;
}

/** A pill button in the filter sheet. */
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("h-8 shrink-0 rounded-full px-3 text-[13px] font-medium transition", active ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-600 hover:bg-navy-100")}
    >
      {children}
    </button>
  );
}

/**
 * The one "Filters" button of a chart and its sheet: time range (today, 7 / 14 / 30 days, this month,
 * all time) or custom dates. A dot on the button shows a range other than the default.
 */
export function RangeFilter({ value, onChange, today, minDate }: { value: DateRange; onChange: (r: DateRange) => void; today: string; minDate: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>(value);

  // Custom dates: both set, in order, at most 92 days apart (the inputs stop at today).
  const custom = draft.kind === "custom" ? draft : null;
  const error = custom
    ? !custom.from || !custom.to
      ? "Pick both dates."
      : custom.from > custom.to
        ? "The start date is after the end date."
        : daysBetween(custom.from, custom.to) > MAX_SPAN_DAYS
          ? "Pick at most 3 months at a time."
          : null
    : null;
  const setCustom = (patch: Partial<{ from: string; to: string }>) => setDraft({ kind: "custom", from: custom?.from ?? "", to: custom?.to ?? "", ...patch });
  const dateInput = "mt-1 h-10 w-full min-w-0 rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900 outline-none transition focus:border-royal-400 focus:ring-2 focus:ring-royal-500/20";

  return (
    <>
      <button
        type="button"
        onClick={() => (setDraft(value), setOpen(true))}
        className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 text-[13px] font-medium text-navy-700 transition hover:border-navy-300"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
        {!sameRange(value, DEFAULT_RANGE) && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-royal-500" aria-label="Filters changed" />}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        handle
        title="Filters"
        action={
          <button type="button" onClick={() => setDraft(DEFAULT_RANGE)} className="text-[13px] font-semibold text-royal-600 hover:text-royal-700">
            Reset
          </button>
        }
        footer={
          <Button className="w-full" disabled={!!error} onClick={() => (onChange(draft), setOpen(false))}>
            Show results
          </Button>
        }
      >
        <section>
          <h3 className="mb-2 text-sm font-semibold text-navy-800">Time range</h3>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={draft.kind === "today"} onClick={() => setDraft({ kind: "today" })}>
              Today
            </Chip>
            {([7, 14, 30] as const).map((n) => (
              <Chip key={n} active={sameRange(draft, { kind: "days", days: n })} onClick={() => setDraft({ kind: "days", days: n })}>
                {n} days
              </Chip>
            ))}
            <Chip active={draft.kind === "month"} onClick={() => setDraft({ kind: "month" })}>
              This month
            </Chip>
            <Chip active={draft.kind === "all"} onClick={() => setDraft({ kind: "all" })}>
              All time
            </Chip>
          </div>
        </section>
        <section className="mt-4">
          <button
            type="button"
            aria-pressed={!!custom}
            onClick={() => (custom ? setDraft(DEFAULT_RANGE) : setCustom({ from: `${today.slice(0, 7)}-01`, to: today }))}
            className={cn("inline-flex items-center gap-1.5 text-sm font-semibold transition", custom ? "text-royal-700" : "text-navy-800 hover:text-navy-900")}
          >
            <CalendarDays className="h-4 w-4" /> Custom dates
          </button>
          {custom && (
            <div className="mt-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0 text-xs text-navy-500">
                  From
                  <input type="date" value={custom.from} min={minDate} max={today} onChange={(e) => setCustom({ from: e.target.value })} className={dateInput} />
                </label>
                <label className="min-w-0 text-xs text-navy-500">
                  To
                  <input type="date" value={custom.to} min={minDate} max={today} onChange={(e) => setCustom({ to: e.target.value })} className={dateInput} />
                </label>
              </div>
              {error && <p className="mt-1.5 text-xs text-danger-600">{error}</p>}
            </div>
          )}
        </section>
      </Modal>
    </>
  );
}
