"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/** Donut with 2px surface gaps between segments, hover highlight and a legend (identity never colour-only). */
export function DonutChart({ slices, size = 150, thickness = 18, center, ariaLabel }: { slices: DonutSlice[]; size?: number; thickness?: number; center?: React.ReactNode; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  let acc = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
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
      <ul className="w-full space-y-2 text-sm">
        {slices.map((s, i) => (
          <li key={s.label} className="flex items-center justify-between gap-3" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="flex items-center gap-2 text-navy-700">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
              {s.label}
            </span>
            <span className="tabular-nums font-semibold text-navy-900">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
