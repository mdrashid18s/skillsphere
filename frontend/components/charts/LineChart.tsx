"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useElementWidth } from "@/hooks/useElementWidth";
import { AXIS_TEXT, GRID, SERIES, showAxisLabel } from "./palette";
import { cn } from "@/utils/cn";

export interface LinePoint {
  label: string;
  value: number;
  /** Optional extra line in the tooltip. */
  detail?: string;
  /** Optional comparison value (e.g. the class average), drawn as a dashed grey line. */
  compare?: number | null;
}

interface Props {
  data: LinePoint[];
  height?: number;
  yMin?: number;
  yMax?: number;
  color?: string;
  format?: (v: number) => string;
  ariaLabel: string;
  area?: boolean;
  /** Name of the comparison line in the tooltip. */
  compareLabel?: string;
}

/** The comparison (class average) line: solid, as thick as the main line, in a light, low-opacity grey. */
const COMPARE_COLOR = "#9aa3b2";
const COMPARE_OPACITY = 0.45;

/** Line/area chart (plus an optional dashed comparison line) with crosshair + tooltip and a hidden data table for screen readers. */
export function LineChart({ data, height = 220, yMin, yMax, color = SERIES[0], format = (v) => String(Math.round(v)), ariaLabel, area = true, compareLabel = "Class average" }: Props) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 16, r: 20, b: 28, l: 40 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;

  const { min, max, ticks } = useMemo(() => {
    const vals = [...data.map((d) => d.value), ...data.map((d) => d.compare).filter((v): v is number => typeof v === "number")];
    let lo = yMin ?? Math.min(...vals);
    let hi = yMax ?? Math.max(...vals);
    if (lo === hi) {
      lo -= 10;
      hi += 10;
    }
    const span = hi - lo;
    if (yMin === undefined) lo = Math.max(0, Math.floor((lo - span * 0.15) / 10) * 10);
    if (yMax === undefined) hi = Math.ceil((hi + span * 0.15) / 10) * 10;
    const step = (hi - lo) / 4;
    return { min: lo, max: hi, ticks: [0, 1, 2, 3, 4].map((i) => lo + step * i) };
  }, [data, yMin, yMax]);

  const x = (i: number) => pad.l + (data.length <= 1 ? w / 2 : (i / (data.length - 1)) * w);
  const y = (v: number) => pad.t + h - ((v - min) / (max - min || 1)) * h;
  const path = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const areaPath = `${path} L${x(data.length - 1)},${pad.t + h} L${x(0)},${pad.t + h} Z`;
  // The comparison line skips points without a value (e.g. before anyone else had tested).
  const comparePath = data
    .map((d, i) => (typeof d.compare === "number" ? { i, v: d.compare } : null))
    .reduce((acc, p, idx, all) => {
      if (!p) return acc;
      const prev = all[idx - 1];
      return `${acc}${prev ? " L" : " M"}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`;
    }, "")
    .trim();
  const hasCompare = data.some((d) => typeof d.compare === "number");
  // The chart has a comparison series but no values yet (no other students): a light grey placeholder
  // line runs through the middle until real class averages arrive.
  const comparePending = !hasCompare && data.some((d) => "compare" in d);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(w / 70))));

  const onMove = (clientX: number, rectLeft: number) => {
    const px = clientX - rectLeft - pad.l;
    const i = Math.round((px / (w || 1)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  const hp = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        onMouseMove={(e) => onMove(e.clientX, e.currentTarget.getBoundingClientRect().left)}
        onMouseLeave={() => setHover(null)}
        onTouchMove={(e) => e.touches[0] && onMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect().left)}
        onTouchEnd={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`area-${ariaLabel.length}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.18" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} stroke={GRID} strokeDasharray={t === min ? undefined : "3 4"} />
            <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill={AXIS_TEXT}>
              {format(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) =>
          showAxisLabel(i, data.length, labelEvery, data.length > 1 ? ((data.length - 1 - i) / (data.length - 1)) * w : w, 60) ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={AXIS_TEXT}>
              {d.label}
            </text>
          ) : null,
        )}
        {area && data.length > 1 && <motion.path d={areaPath} fill={`url(#area-${ariaLabel.length})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />}
        {comparePending && w > 0 && (
          <g aria-hidden>
            <line x1={pad.l} x2={pad.l + w} y1={pad.t + h / 2} y2={pad.t + h / 2} stroke={COMPARE_COLOR} strokeOpacity={COMPARE_OPACITY} strokeWidth={2} strokeLinecap="round" />
            <text x={pad.l + w} y={pad.t + h / 2 - 8} textAnchor="end" fontSize="11" fill={AXIS_TEXT} fillOpacity={0.75}>
              {compareLabel}
            </text>
          </g>
        )}
        {hasCompare && (
          <>
            <path d={comparePath} fill="none" stroke={COMPARE_COLOR} strokeOpacity={COMPARE_OPACITY} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {data.map((d, i) => (typeof d.compare === "number" ? <circle key={`c${i}`} cx={x(i)} cy={y(d.compare)} r={2.5} fill={COMPARE_COLOR} fillOpacity={COMPARE_OPACITY} /> : null))}
          </>
        )}
        {data.length > 1 && (
          <motion.path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
        )}
        {data.length === 1 ? (
          <g>
            <circle cx={x(0)} cy={y(data[0].value)} r={14} fill={color} fillOpacity={0.15} />
            <circle cx={x(0)} cy={y(data[0].value)} r={6} fill={color} stroke="#fff" strokeWidth={2} />
            <text x={x(0)} y={y(data[0].value) - 12} textAnchor="middle" fontSize="12" fontWeight="700" fill={color}>
              {format(data[0].value)}
            </text>
          </g>
        ) : (
          data.length <= 16 && data.map((d, i) => <circle key={i} cx={x(i)} cy={y(d.value)} r={3.5} fill="#fff" stroke={color} strokeWidth={2} />)
        )}
        {hover !== null && hp && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + h} stroke={AXIS_TEXT} strokeOpacity={0.4} />
            <circle cx={x(hover)} cy={y(hp.value)} r={5} fill={color} stroke="#fff" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hover !== null && hp && (
        // Comfortable minimum width (140px) growing up to 280px; near edges opens toward center.
        <div
          className={cn(
            "pointer-events-none absolute z-10 min-w-[140px] w-max max-w-[280px] -translate-y-full rounded-xl border border-navy-100 bg-white px-4 py-2.5 text-xs shadow-soft",
            x(hover) > width * 0.65 ? "-translate-x-full" : x(hover) < width * 0.35 ? "translate-x-0" : "-translate-x-1/2",
          )}
          style={{ left: x(hover) + (x(hover) > width * 0.65 ? -8 : x(hover) < width * 0.35 ? 8 : 0), top: y(hp.value) - 10 }}
        >
          <div className="whitespace-nowrap font-medium text-navy-500">{hp.label}</div>
          <div className="whitespace-nowrap font-display text-sm font-semibold tabular-nums text-navy-900">{format(hp.value)}</div>
          {typeof hp.compare === "number" && (
            <div className="whitespace-nowrap text-navy-500">
              {compareLabel}: <b className="tabular-nums text-navy-700">{format(hp.compare)}</b>
            </div>
          )}
          {hp.detail && <div className="text-navy-500">{hp.detail}</div>}
        </div>
      )}
      {/* A table ignores the 1px sr-only width, so the hidden box is a div around it (else the page scrolls sideways). */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <tbody>
            {data.map((d, i) => (
              <tr key={i}>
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
