"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { animate, motion } from "framer-motion";
import { TrendingDown, TrendingUp } from "lucide-react";
import { formatOneDecimal } from "@/utils/format";
import { cn } from "@/utils/cn";
import { InfoTip } from "@/components/common/InfoTip";
import { useInStatStrip } from "./StatStrip";

interface Props {
  label: string;
  value: number;
  format?: (v: number) => string;
  /** The full figure, when `format` shortens it (e.g. "104.1K"): shown from the top-right "i" tooltip. */
  exact?: (v: number) => string;
  icon: ReactNode;
  delta?: { value: number; label: string } | null;
  footer?: ReactNode;
  index?: number;
  /** Colour of the number (e.g. skill score red → green). */
  valueColor?: string;
  /** Meaning-based colour of the icon tile and the card's faint wash (see the tones in globals.css). */
  tone?: Tone;
  /** Short explanation shown from the small "i" in the top-right corner of the card. */
  hint?: string;
  /** The whole card opens this page. */
  href?: string;
  /** A picture on the right of the number (e.g. the rank's trophy). */
  aside?: ReactNode;
  /** Three to a row on phones: no icon tile below 640px and a little less padding, so the label has room. */
  dense?: boolean;
  /** The icon on a tinted square (as inside a StatStrip) on a separate card too. */
  chip?: boolean;
  /** Phones (below 640px): icon and `i` on top, then the number, then the label; no footer. */
  phoneStack?: boolean;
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
export function StatTile({ label, value, format = (v) => String(Math.round(v)), exact, icon, delta, footer, index = 0, valueColor, tone = "indigo", hint, href, aside, dense = false, chip = false, phoneStack = false }: Props) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const c = animate(0, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setN });
    return () => c.stop();
  }, [value]);
  const up = (delta?.value ?? 0) >= 0;
  const exactText = exact && exact(value) !== format(value) ? exact(value) : null;
  const tip = exactText && hint ? `${exactText} · ${hint}` : exactText ?? hint ?? null;
  // Inside a StatStrip the tile is a plain cell; the strip draws the box and the lines between cells.
  const inStrip = useInStatStrip();
  const card = (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group flex h-full flex-col",
        inStrip ? cn("px-3 py-2.5 sm:px-4 sm:py-3.5", href && "transition-colors hover:bg-navy-50/60") : cn("tint min-w-0 rounded-2xl border border-navy-100 bg-white shadow-card sm:p-3.5", dense ? "p-2" : "p-2.5", href && "hover:border-navy-200"),
        href && "cursor-pointer",
        TONE_CLASS[tone],
      )}
    >
      {/* phoneStack: on phones the icon and the "i" share the top line, the label goes under the number and the footer is left out. */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <span
          className={cn(
            "grid h-6 w-6 shrink-0 place-items-center rounded-md sm:h-7 sm:w-7 sm:rounded-lg [&_svg]:h-3 [&_svg]:w-3 sm:[&_svg]:h-3.5 sm:[&_svg]:w-3.5",
            // A plain icon gets its tone's colour behind it while the card is hovered.
            inStrip || chip ? "icon-chip" : "transition-colors duration-200 group-hover:bg-[var(--tone-solid)] group-hover:text-white",
            !phoneStack && "max-[349px]:hidden",
            dense && !phoneStack && "max-sm:hidden",
          )}
        >
          {icon}
        </span>
        <p className={cn("min-w-0 flex-1 whitespace-nowrap truncate text-[11px] font-medium leading-tight tracking-tight text-navy-600 sm:text-[13px] sm:tracking-normal", phoneStack && "max-sm:hidden")} title={label}>
          {label}
        </p>
        {tip && (
          <InfoTip label={hint ? `${label}: ${hint}` : `${label}: ${exactText}`} align="right" className={cn("ml-auto shrink-0", dense && !phoneStack && "max-[359px]:hidden")}>
            {tip}
          </InfoTip>
        )}
      </div>
      <div className={cn("mt-1.5 flex flex-wrap items-end gap-x-2.5 gap-y-1.5 sm:mt-2.5", phoneStack && "max-sm:mt-2.5")}>
        <p className="font-display text-[22px] font-bold leading-none tracking-[-0.03em] text-navy-900 tabular-nums min-[400px]:text-[24px] sm:text-[26px]" style={valueColor ? { color: valueColor } : undefined}>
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
      {phoneStack && (
        <p className="mt-1 truncate text-[12px] text-navy-500 sm:hidden">
          {label}
        </p>
      )}
      {footer && (
        <div className={cn("flex flex-1 flex-col", phoneStack && "max-sm:hidden")}>
          <div className="min-h-2.5 flex-1" aria-hidden />
          <div className="border-t border-navy-100 pt-2.5">{footer}</div>
        </div>
      )}    </motion.div>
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
