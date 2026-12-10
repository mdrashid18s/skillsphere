"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** Below this share a slice is too thin to carry its name on the ring (hover still shows it). */
const MIN_RING_LABEL_SHARE = 0.08;

/**
 * Donut with 2px surface gaps between segments and hover highlight (identity never colour-only).
 * `labels`: "legend" = a list with bars beside / under the donut; "ring" = each slice's name and % written
 * on the slice itself (use a thicker ring).
 */
export function DonutChart({
  slices,
  size = 160,
  thickness = 20,
  center,
  ariaLabel,
  formatValue = (v) => String(v),
  labels = "legend",
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  center?: React.ReactNode;
  ariaLabel: string;
  formatValue?: (v: number) => string;
  labels?: "legend" | "ring";
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let acc = 0;
  const arcs = slices.map((s) => {
    const len = (s.value / total) * c;
    const start = acc;
    acc += len;
    // Middle of the slice, clockwise from the top.
    const mid = ((start + len / 2) / c) * 2 * Math.PI;
    return { len, start, x: size / 2 + r * Math.sin(mid), y: size / 2 - r * Math.cos(mid) };
  });

  const donut = (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={ariaLabel}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f4f6fa" strokeWidth={thickness} />
        {slices.map((s, i) => {
          const dash = Math.max(0, arcs[i].len - gap);
          return (
            <motion.circle
              key={s.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? thickness + 4 : thickness}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-arcs[i].start}
              initial={{ opacity: 0 }}
              animate={{ opacity: hover === null || hover === i ? 1 : 0.35 }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer" }}
            >
              <title>{`${s.label}: ${formatValue(s.value)} (${Math.round((s.value / total) * 100)}%)`}</title>
            </motion.circle>
          );
        })}
      </svg>
      {labels === "ring" &&
        slices.map((s, i) =>
          s.value / total >= MIN_RING_LABEL_SHARE ? (
            <span
              key={s.label}
              aria-hidden
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center text-[11px] font-bold leading-tight text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.35)]"
              style={{ left: arcs[i].x, top: arcs[i].y }}
            >
              {s.label}
              <span className="block text-[10px] font-semibold opacity-90">{`${Math.round((s.value / total) * 100)}%`}</span>
            </span>
          ) : null,
        )}
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        {hover !== null && slices[hover] ? (
          <div>
            <div className="font-display text-xl font-bold tabular-nums text-navy-900">{Math.round(((slices[hover]?.value ?? 0) / total) * 100)}%</div>
            <div className="text-xs text-navy-500">{`${slices[hover]?.label} · ${formatValue(slices[hover]?.value ?? 0)}`}</div>
          </div>
        ) : (
          center
        )}
      </div>
    </div>
  );

  if (labels === "ring") return <div className="flex justify-center">{donut}</div>;
  return (
    // Side by side when the card has room, otherwise the legend wraps under the donut (by the card's width, not the screen's).
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-5">
      {donut}
      <DonutLegend slices={slices} formatValue={formatValue} onHover={setHover} className="min-w-[13rem] flex-1" />
    </div>
  );
}

/** Each slice: name, % and count over a bar. Also used on its own (e.g. the question bank's difficulty split). */
export function DonutLegend({
  slices,
  formatValue = (v) => String(v),
  onHover,
  className,
}: {
  slices: DonutSlice[];
  formatValue?: (v: number) => string;
  onHover?: (i: number | null) => void;
  className?: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <ul className={`space-y-3 text-sm ${className ?? ""}`}>
      {slices.map((s, i) => {
        const pct = Math.round((s.value / total) * 100);
        return (
          <li key={s.label} className="space-y-1.5" onMouseEnter={() => onHover?.(i)} onMouseLeave={() => onHover?.(null)}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 font-medium text-navy-700">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                {s.label}
              </span>
              <span className="flex shrink-0 items-center gap-2 tabular-nums">
                <span className="text-xs text-navy-400">{pct}%</span>
                <span className="font-semibold text-navy-900">{formatValue(s.value)}</span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
              <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: s.color }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
