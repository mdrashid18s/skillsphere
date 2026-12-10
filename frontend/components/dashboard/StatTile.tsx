"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { animate, motion } from "framer-motion";
import { Info, TrendingDown, TrendingUp } from "lucide-react";
import { formatOneDecimal } from "@/utils/format";
import { cn } from "@/utils/cn";
import { InfoTip } from "@/components/common/InfoTip";
import { useInStatStrip } from "./StatStrip";

interface Props {
  label: string;
  value: number;
  format?: (v: number) => string;
  /** The full figure, when `format` shortens it (e.g. "104.1K"): shown from a small "i" beside the number. */
  exact?: (v: number) => string;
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
export function StatTile({ label, value, format = (v) => String(Math.round(v)), exact, icon, delta, footer, index = 0, valueColor, tone = "indigo", hint, href, aside }: Props) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const c = animate(0, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setN });
    return () => c.stop();
  }, [value]);
  const up = (delta?.value ?? 0) >= 0;
  // Inside a StatStrip the tile is a plain cell; the strip draws the box and the lines between cells.
  const inStrip = useInStatStrip();
  const card = (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group flex h-full flex-col",
        inStrip ? cn("px-3.5 py-3.5 sm:px-5 sm:py-4", href && "transition-colors hover:bg-navy-50/60") : cn("tint min-w-0 rounded-2xl border border-navy-100 bg-white p-3.5 shadow-card sm:p-4", href && "hover:border-navy-200"),
        href && "cursor-pointer",
        TONE_CLASS[tone],
      )}
    >
      {/* Small icon and tight gaps leave room for the label; a long one wraps to a second line instead of being cut.
          Under 360px the icon is dropped so two tiles side by side still fit whole words. */}
      <div className="flex min-h-[2.125rem] items-center gap-2">
        <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg max-[359px]:hidden [&_svg]:h-3.5 [&_svg]:w-3.5", inStrip && "icon-chip")}>{icon}</span>
        <p className="min-w-0 break-words text-[12.5px] font-medium leading-tight text-navy-600 sm:line-clamp-2 sm:text-[13px]" title={label}>
          {label}
        </p>
        {hint && (
          <span className="ml-auto shrink-0 self-start text-navy-300 transition-colors hover:text-navy-500" title={hint} aria-label={hint}>
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-end sm:mt-4 gap-x-2.5 gap-y-1.5">
        <p className="font-display text-[24px] font-bold leading-none tracking-[-0.03em] text-navy-900 tabular-nums min-[400px]:text-[28px] sm:text-[30px]" style={valueColor ? { color: valueColor } : undefined}>
          {format(n)}
        </p>
        {exact && exact(value) !== format(value) && (
          <InfoTip label={`${label}: ${exact(value)}`} className="-ml-1 mb-0.5 self-start sm:mb-1">
            {exact(value)}
          </InfoTip>
        )}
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
          <div className="border-t border-navy-100 pt-3 sm:pt-3.5">{footer}</div>
        </>
      )}
    </motion.div>
  );
  return href ? (
    <Link
      href={href}
      aria-label={`${label}: ${exact ? exact(value) : format(value)}. Open`}
      className={cn("block focus-visible:outline-none", inStrip ? "focus-visible:bg-navy-50" : "rounded-2xl focus-visible:ring-2 focus-visible:ring-royal-500/60")}
    >
      {card}
    </Link>
  ) : (
    card
  );
}
