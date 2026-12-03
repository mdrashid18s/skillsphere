"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** Donut with 2px surface gaps between segments, hover highlight and a legend (identity never colour-only). */
export function DonutChart({
  slices,
  size = 160,
  thickness = 20,
  center,
  ariaLabel,
  formatValue = (v) => String(v),
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  center?: React.ReactNode;
  ariaLabel: string;
  formatValue?: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let acc = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={ariaLabel}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f4f6fa" strokeWidth={thickness} />
          {slices.map((s, i) => {
            const len = (s.value / total) * c;
            const dash = Math.max(0, len - gap);
            const offset = -acc;
            acc += len;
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
                strokeDashoffset={offset}
                initial={{ opacity: 0 }}
                animate={{ opacity: hover === null || hover === i ? 1 : 0.35 }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                style={{ cursor: "pointer" }}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          {hover !== null && slices[hover] ? (
            <div>
              <div className="font-display text-xl font-bold tabular-nums text-navy-900">{Math.round(((slices[hover]?.value ?? 0) / total) * 100)}%</div>
              <div className="text-xs text-navy-500">{slices[hover]?.label}</div>
            </div>
          ) : (
            center
          )}
        </div>
      </div>
      <ul className="w-full space-y-3 text-sm">
        {slices.map((s, i) => {
          const pct = Math.round((s.value / total) * 100);
          return (
            <li
              key={s.label}
              className="space-y-1.5"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium text-navy-700">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                  {s.label}
                </span>
                <span className="flex items-center gap-2 tabular-nums">
                  <span className="text-xs text-navy-400">{pct}%</span>
                  <span className="font-semibold text-navy-900">{formatValue(s.value)}</span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%`, backgroundColor: s.color }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
