"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useElementWidth } from "@/hooks/useElementWidth";
import { AXIS_TEXT, GRID, SERIES, showAxisLabel } from "./palette";

export interface Column {
  label: string;
  value: number;
  color?: string;
}

/** Vertical bars anchored to the baseline with 4px rounded data-ends and a hover tooltip. */
export function ColumnChart({ data, height = 200, max, format = (v) => String(Math.round(v)), ariaLabel }: { data: Column[]; height?: number; max?: number; format?: (v: number) => string; ariaLabel: string }) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 20, r: 20, b: 26, l: 34 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;
  const top = max ?? Math.max(1, ...data.map((d) => d.value)) * 1.15;
  const slot = w / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(36, slot - 2));
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(w / 56))));
  const ticks = [0, 0.5, 1].map((t) => t * top);

  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={height} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={pad.l + w} y1={pad.t + h - (t / top) * h} y2={pad.t + h - (t / top) * h} stroke={GRID} strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.l - 6} y={pad.t + h - (t / top) * h} dy="0.32em" textAnchor="end" fontSize="11" fill={AXIS_TEXT}>
              {format(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const bh = Math.max(1, (d.value / top) * h);
          const x = pad.l + i * slot + (slot - bw) / 2;
          const y = pad.t + h - bh;
          const r = Math.min(4, bw / 2);
          // Rounded top, square baseline.
          const p = `M${x},${pad.t + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + bw - r},${y} Q${x + bw},${y} ${x + bw},${y + r} L${x + bw},${pad.t + h} Z`;
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={h} fill="transparent" />
              <motion.path
                d={p}
                fill={d.color ?? SERIES[0]}
                initial={{ opacity: 0, scaleY: 0 }}
                animate={{ opacity: hover === null || hover === i ? 1 : 0.45, scaleY: 1 }}
                style={{ transformOrigin: `0px ${pad.t + h}px` }}
                transition={{ duration: 0.6, delay: i * 0.015 }}
              />
              {showAxisLabel(i, data.length, labelEvery, (data.length - 1 - i) * slot, 52) && (
                <text x={x + bw / 2} y={height - 8} textAnchor="middle" fontSize="11" fill={AXIS_TEXT}>
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs shadow-soft"
          style={{ left: Math.min(Math.max(pad.l + hover * slot + slot / 2, 50), width - 50), top: 0 }}
        >
          <span className="text-navy-500">{data[hover]?.label}: </span>
          <span className="font-semibold tabular-nums text-navy-900">{format(data[hover]?.value ?? 0)}</span>
        </div>
      )}
      {/* A table ignores the 1px sr-only width, so the hidden box is a div around it (else the page scrolls sideways). */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <th>{d.label}</th>
                <td>{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
