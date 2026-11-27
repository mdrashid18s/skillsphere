"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useElementWidth } from "@/hooks/useElementWidth";
import { AXIS_TEXT, GRID, SERIES } from "./palette";

export interface LinePoint {
  label: string;
  value: number;
  /** Optional extra line in the tooltip. */
  detail?: string;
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
}

/** Single-series line/area chart with crosshair + tooltip and a hidden data table for screen readers. */
export function LineChart({ data, height = 220, yMin, yMax, color = SERIES[0], format = (v) => String(Math.round(v)), ariaLabel, area = true }: Props) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { t: 16, r: 16, b: 28, l: 40 };
  const w = width - pad.l - pad.r;
  const h = height - pad.t - pad.b;

  const { min, max, ticks } = useMemo(() => {
    const vals = data.map((d) => d.value);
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
          i % labelEvery === 0 || i === data.length - 1 ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={AXIS_TEXT}>
              {d.label}
            </text>
          ) : null,
        )}
        {area && data.length > 1 && <motion.path d={areaPath} fill={`url(#area-${ariaLabel.length})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />}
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
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-xs shadow-soft"
          style={{ left: Math.min(Math.max(x(hover), 60), width - 60), top: y(hp.value) - 10 }}
        >
          <div className="font-medium text-navy-500">{hp.label}</div>
          <div className="font-display text-sm font-semibold tabular-nums text-navy-900">{format(hp.value)}</div>
          {hp.detail && <div className="text-navy-500">{hp.detail}</div>}
        </div>
      )}
      <table className="sr-only">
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
  );
}
