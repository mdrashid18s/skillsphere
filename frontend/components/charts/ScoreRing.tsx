"use client";

import { useEffect, useState, type ReactNode } from "react";
import { animate, motion } from "framer-motion";
import { scoreColor } from "@/utils/scoreColor";

interface Props {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  label?: ReactNode;
  sublabel?: ReactNode;
  format?: (v: number) => string;
  gradient?: boolean;
  /** false = render the final state immediately (no fill/count animation). */
  animated?: boolean;
  /** Use light text when the ring sits on a dark background. */
  onDark?: boolean;
  /** Colour ring and number by the value: red (low) → green (high). On by default for every ring; pass false for a fixed colour. */
  scoreColored?: boolean;
  /** Colour of the number in the centre (e.g. the same band colour as the ring). */
  textColor?: string;
}

/** Circular progress indicator with a counting number in the centre (animated by default). */
export function ScoreRing({ value, max = 100, size = 160, stroke = 12, color = "#252e40", track = "#E8ECF3", label, sublabel, format = (v) => String(Math.round(v)), gradient, animated = true, onDark = false, scoreColored = true, textColor }: Props) {
  if (scoreColored) {
    color = scoreColor(value, max);
    gradient = false;
  }
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  const [display, setDisplay] = useState(animated ? 0 : value);
  const gid = `ring-${size}-${stroke}`;

  useEffect(() => {
    if (!animated) {
      setDisplay(value);
      return;
    }
    const controls = animate(0, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: setDisplay });
    return () => controls.stop();
  }, [value, animated]);

  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${format(value)} out of ${max}`}>
      <svg width={size} height={size} className="-rotate-90">
        {gradient && (
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#18202F" />
              <stop offset="0.6" stopColor="#18202F" />
              <stop offset="1" stopColor="#1C2541" />
            </linearGradient>
          </defs>
        )}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={gradient ? `url(#${gid})` : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: animated ? c : c * (1 - pct) }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: animated ? 1.4 : 0, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`font-display font-bold tabular-nums ${onDark ? "text-white" : "text-navy-900"}`} style={{ fontSize: size * 0.22, ...(textColor && !onDark ? { color: textColor } : scoreColored && !onDark ? { color: scoreColor(display, max) } : {}) }}>
          {format(display)}
        </span>
        {label && <span className={`mt-0.5 text-xs font-medium ${onDark ? "text-white/60" : "text-navy-500"}`}>{label}</span>}
        {sublabel}
      </div>
    </div>
  );
}
