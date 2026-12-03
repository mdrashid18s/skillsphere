"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { animate } from "framer-motion";
import { ArrowRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { scoreBand, scoreColor, scoreTint } from "@/utils/scoreColor";
import { formatOneDecimal } from "@/utils/format";
import { cn } from "@/utils/cn";

/*
 * Score gauge (the dashboard's overall percentage): a 240° dial whose track is split into the score bands (Needs work → Excellent,
 * each a pale tint of its colour), a solid arc up to the score in the score's colour, a marker at the
 * score, and fine ticks every 10%. The number sits in the middle; the band and the change since the last
 * test sit underneath. The whole gauge links to the Skill Score page.
 */

const CX = 110;
const CY = 106;
const R = 86;
const START = 150; // degrees, SVG coordinates (0° = right, clockwise)
const SWEEP = 240;
const BANDS = [0, 0.3, 0.5, 0.7, 0.85, 1];
const STEP = 0.01; // score arc is drawn in 1% steps

const rad = (d: number) => (d * Math.PI) / 180;
const pt = (deg: number, r = R) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))] as const;
const angle = (f: number) => START + SWEEP * f;

/** Arc path from fraction a to fraction b of the dial. */
function arc(a: number, b: number) {
  const [x1, y1] = pt(angle(a));
  const [x2, y2] = pt(angle(b));
  const large = SWEEP * (b - a) > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

interface Props {
  value: number;
  max?: number;
  /** Points gained or lost since the last test; null = first test (baseline). */
  delta?: number | null;
  /** Where the gauge links to; without it the gauge is a plain figure (e.g. on the skill score tab itself). */
  href?: string;
  label?: string;
  /** Smaller dial (≈ 170 × 124) with the band and change on one line, for tight spaces like the dashboard hero. */
  compact?: boolean;
  /** Shown after the number and the end label, e.g. "%". */
  suffix?: string;
  /** Decimal places for the number and the change. */
  decimals?: number;
}

export function SkillGauge({ value, max = 1000, delta = null, href, label = "Skill score", compact = false, suffix = "", decimals = 0 }: Props) {
  const fmt = (v: number) => `${formatOneDecimal(v)}${suffix}`;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const c = animate(0, value, { duration: 1.3, ease: [0.22, 1, 0.36, 1], onUpdate: setShown });
    return () => c.stop();
  }, [value]);

  const f = Math.max(0, Math.min(1, shown / max));
  const color = scoreColor(value, max);
  const tip = scoreColor(shown, max); // marker follows the arc's colour while it fills
  const [kx, ky] = pt(angle(f));
  const gap = 0.006; // small gap between band segments

  const body = (
    <>
      <div className={compact ? "relative h-[131px] w-[170px]" : "relative h-[170px] w-[220px]"}>
        <svg viewBox="0 0 220 170" className="h-full w-full overflow-visible" aria-hidden>
          {/* Fine ticks every 10% outside the dial (the middle one longer); the ends carry the 0 / max labels instead. */}
          {Array.from({ length: 9 }, (_, k) => {
            const i = k + 1;
            const major = i === 5;
            const [x1, y1] = pt(angle(i / 10), R + 10);
            const [x2, y2] = pt(angle(i / 10), R + (major ? 16 : 13));
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={major ? "#AAB3C3" : "#D5DAE3"} strokeWidth={major ? 1.5 : 1} strokeLinecap="round" />;
          })}
          {/* Band segments (pale tints) */}
          {BANDS.slice(0, -1).map((a, i) => {
            const b = BANDS[i + 1];
            // Same hue scale as scoreColor (red 0° → green 135°), pale enough to read as a track.
            const tint = `hsl(${Math.round(135 * ((a + b) / 2))} 62% 89%)`;
            return <path key={a} d={arc(a + (i ? gap : 0), b - (i < BANDS.length - 2 ? gap : 0))} fill="none" stroke={tint} strokeWidth={10} strokeLinecap="butt" />;
          })}
          {/* Score arc: drawn in short steps, each in the colour of its own point on the scale,
              so it always starts red at 0 and runs through orange and yellow to green up to the score. */}
          {f > 0.004 &&
            Array.from({ length: Math.ceil(f / STEP) }, (_, i) => {
              const a = i * STEP;
              const b = Math.min(f, a + STEP * 1.6); // slight overlap hides seams
              return <path key={i} d={arc(a, b)} fill="none" stroke={scoreColor(a * max, max)} strokeWidth={10} strokeLinecap="round" />;
            })}
          {/* Marker */}
          <circle cx={kx} cy={ky} r={7.5} fill="#fff" stroke={tip} strokeWidth={3} />
          {/* End labels, outside the dial at each end */}
          <text x={pt(START, R + 18)[0]} y={pt(START, R + 18)[1] + 3} textAnchor="middle" className="fill-navy-400 text-[10px] font-medium">0</text>
          <text x={pt(START + SWEEP, R + 18)[0]} y={pt(START + SWEEP, R + 18)[1] + 3} textAnchor="middle" className="fill-navy-400 text-[10px] font-medium">{`${max}${suffix}`}</text>
        </svg>
        <div className={cn("absolute inset-x-0 flex flex-col items-center text-center", compact ? "top-[46px]" : "top-[60px]")}>
          <span className={cn("font-semibold uppercase tracking-[0.12em] text-navy-500", compact ? "text-[9.5px]" : "text-[10.5px]")}>{label}</span>
          <span className={cn("mt-1 font-display font-bold leading-none tracking-[-0.03em] text-navy-900 tabular-nums", compact ? (suffix ? "text-[26px]" : "text-[30px]") : "text-[40px]")}>{fmt(shown)}</span>
        </div>
      </div>
      {compact ? (
        // Band and change on one line, just under the dial.
        <div className="mt-1 flex items-center gap-2">
          <span className="rounded-full px-2 py-0.5 text-[11.5px] font-semibold" style={{ background: scoreTint(value, max), color }}>
            {scoreBand(value, max)}
          </span>
          {delta !== null && delta !== 0 && (
            <span className={cn("inline-flex items-center gap-0.5 text-[11.5px] font-semibold tabular-nums", delta > 0 ? "text-success-700" : "text-danger-600")} title="Since last test">
              {delta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {delta > 0 ? "+" : ""}
              {formatOneDecimal(delta)}{suffix || "%"}
            </span>
          )}
        </div>
      ) : (
      <div className="-mt-4 flex flex-col items-center gap-2">
        <span className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ background: scoreTint(value, max), color }}>
          {scoreBand(value, max)}
        </span>
        <span className={cn("inline-flex items-center gap-1 text-[12px] font-medium", delta === null || delta === 0 ? "text-navy-500" : delta > 0 ? "text-success-700" : "text-danger-600")}>
          {delta === null ? (
            <>
              <Minus className="h-3.5 w-3.5" /> Baseline score
            </>
          ) : delta === 0 ? (
            <>
              <Minus className="h-3.5 w-3.5" /> No change since last test
            </>
          ) : (
            <>
              {delta > 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
              {delta > 0 ? "+" : ""}
              {formatOneDecimal(delta)}{suffix || "%"} since last test
            </>
          )}
        </span>
        {href && (
          <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-royal-700 transition-colors group-hover:text-royal-800">
            View details <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        )}
      </div>
      )}
    </>
  );

  const summary = `${label} ${fmt(value)} out of ${max}${suffix}, ${scoreBand(value, max)}`;
  return href ? (
    <Link href={href} className="group flex flex-col items-center rounded-2xl px-2 pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60" aria-label={`${summary}. View details`}>
      {body}
    </Link>
  ) : (
    <div className="flex flex-col items-center px-2 pb-1" role="img" aria-label={summary}>
      {body}
    </div>
  );
}
