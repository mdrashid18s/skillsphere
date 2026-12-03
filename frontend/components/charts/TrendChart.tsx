"use client";

import { useId } from "react";
import { AXIS_TEXT, GRID } from "./palette";

export interface TrendPoint {
  label: string;
  /** The student's score, 0–100. */
  value: number;
  /** The class average for the same test (dashed grey line); null when unknown. */
  compare?: number | null;
  /** Shown on hover. */
  detail?: string;
}

const W = 720;
const H = 260;
const PAD = { top: 12, right: 16, bottom: 28, left: 36 };

/**
 * Score per test (0–100): the student's line, the class average as a dashed grey line, and a
 * faint red band below `attentionBelow` (scores there need attention). Scales to its container.
 */
export function TrendChart({ points, color = "#355c9e", compareColor = "#9aa3b2", attentionBelow = 60, ariaLabel }: { points: TrendPoint[]; color?: string; compareColor?: string; attentionBelow?: number; ariaLabel: string }) {
  const clipId = useId();
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length <= 1 ? innerW / 2 : (i * innerW) / (points.length - 1));
  const y = (v: number) => PAD.top + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;
  // A line through the known values; a missing value breaks the line (new "M" segment).
  const path = (vals: (number | null | undefined)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null || v === undefined) {
        pen = false;
        return;
      }
      d += `${pen ? " L" : " M"} ${x(i)},${y(v)}`;
      pen = true;
    });
    return d.trim();
  };
  const hasCompare = points.some((p) => p.compare !== null && p.compare !== undefined);
  // Label every point when few, else first / middle / last.
  const labelAt = (i: number) => points.length <= 8 || i === 0 || i === points.length - 1 || i === Math.floor((points.length - 1) / 2);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={ariaLabel}>
      <defs>
        <clipPath id={clipId}>
          <rect x={PAD.left} y={PAD.top} width={innerW} height={innerH} />
        </clipPath>
      </defs>
      {/* "Needs attention" zone */}
      <rect x={PAD.left} y={y(attentionBelow)} width={innerW} height={y(0) - y(attentionBelow)} fill="#dc2626" opacity={0.05} />
      {[0, 20, 40, 60, 80, 100].map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke={GRID} strokeDasharray={v === attentionBelow ? "4 4" : undefined} />
          <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill={AXIS_TEXT}>
            {v}
          </text>
        </g>
      ))}
      {points.map((p, i) =>
        labelAt(i) ? (
          <text key={`l${i}`} x={x(i)} y={H - 8} textAnchor={points.length > 1 && i === 0 ? "start" : points.length > 1 && i === points.length - 1 ? "end" : "middle"} fontSize="11" fill={AXIS_TEXT}>
            {p.label}
          </text>
        ) : null,
      )}
      <g clipPath={`url(#${clipId})`}>
        {hasCompare && <path d={path(points.map((p) => p.compare))} fill="none" stroke={compareColor} strokeOpacity={0.45} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {points.length > 1 && <path d={path(points.map((p) => p.value))} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
      </g>
      {points.map((p, i) => (
        <circle key={`p${i}`} cx={x(i)} cy={y(p.value)} r={4} fill={p.value < attentionBelow ? "#dc2626" : color} stroke="#fff" strokeWidth={1.5}>
          <title>{`${p.label}: ${Math.round(p.value)}%${p.compare !== null && p.compare !== undefined ? ` · class average ${Math.round(p.compare)}%` : ""}${p.detail ? ` · ${p.detail}` : ""}`}</title>
        </circle>
      ))}
    </svg>
  );
}

/** Tiny score line for a subject card (0–100). */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 240;
  const h = 36;
  const x = (i: number) => (values.length <= 1 ? w / 2 : 4 + (i * (w - 8)) / (values.length - 1));
  const y = (v: number) => 4 + (h - 8) - (Math.max(0, Math.min(100, v)) / 100) * (h - 8);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-full" aria-hidden preserveAspectRatio="none">
      <line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke={GRID} strokeDasharray="3 4" />
      {values.length > 1 && <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
      {values.length > 0 && <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3.5} fill={color} />}
    </svg>
  );
}
