"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { animate, motion } from "framer-motion";
import { Info, TrendingDown, TrendingUp } from "lucide-react";
import { formatOneDecimal } from "@/utils/format";
import { cn } from "@/utils/cn";

interface Props {
  label: string;
  value: number;
  format?: (v: number) => string;
  icon: ReactNode;
  delta?: { value: number; label: string } | null;
  footer?: ReactNode;
  index?: number;
  /** Colour of the number (e.g. skill score red → green). */
  valueColor?: string;
  /** Meaning-based colour of the icon tile and the card's faint wash (see the tones in globals.css). */
  tone?: Tone;
  /** Short explanation shown from a small "i" next to the label. */
  hint?: string;
  /** The whole card opens this page. */
  href?: string;
  /** A picture on the right of the number (e.g. the rank's trophy). */
  aside?: ReactNode;
}

export type Tone = "indigo" | "success" | "info" | "violet" | "warning" | "gold" | "orange" | "danger" | "slate";
const TONE_CLASS: Record<Tone, string> = {
  indigo: "tone-indigo",
  success: "tone-success",
  info: "tone-info",
  violet: "tone-violet",
  warning: "tone-warning",
  gold: "tone-gold",
  orange: "tone-orange",
  danger: "tone-danger",
  slate: "tone-slate",
};

/**
 * KPI card: icon tile and label on top, a large counting number, an optional change pill,
 * and a footer (progress, scale or a short note) under a hairline. Cards in a row line up because
 * the footer is pushed to the bottom.
 */
export function StatTile({ label, value, format = (v) => String(Math.round(v)), icon, delta, footer, index = 0, valueColor, tone = "indigo", hint, href, aside }: Props) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const c = animate(0, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setN });
    return () => c.stop();
  }, [value]);
  const up = (delta?.value ?? 0) >= 0;
  const card = (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn("tint group flex h-full flex-col rounded-2xl border border-navy-100 bg-white p-5 shadow-card", href && "cursor-pointer hover:border-navy-200", TONE_CLASS[tone])}
    >
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        <p className="truncate text-[13px] font-medium text-navy-600">{label}</p>
        {hint && (
          <span className="ml-auto shrink-0 text-navy-300 transition-colors hover:text-navy-500" title={hint} aria-label={hint}>
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-x-2.5 gap-y-1.5">
        <p className="font-display text-[30px] font-bold leading-none tracking-[-0.03em] text-navy-900 tabular-nums" style={valueColor ? { color: valueColor } : undefined}>
          {format(n)}
        </p>
        {delta && delta.value !== 0 && (
          <p className={cn("mb-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular-nums", up ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")} title={delta.label}>
            {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {up ? "+" : ""}
            {formatOneDecimal(delta.value)}%
            <span className="sr-only"> {delta.label}</span>
          </p>
        )}
        {aside && <div className="-my-3 ml-auto shrink-0">{aside}</div>}
      </div>
      {footer && (
        <>
          <div className="min-h-4 flex-1" aria-hidden />
          <div className="border-t border-navy-100 pt-3.5">{footer}</div>
        </>
      )}
    </motion.div>
  );
  return href ? (
    <Link href={href} aria-label={`${label}: ${format(value)}. Open`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60">
      {card}
    </Link>
  ) : (
    card
  );
}
