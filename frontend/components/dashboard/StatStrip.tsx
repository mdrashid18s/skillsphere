"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { InfoTip } from "@/components/common/InfoTip";
import { cn } from "@/utils/cn";
import type { Tone } from "./StatTile";

const InStrip = createContext(false);

/** True inside a StatStrip: a StatTile then draws as a plain cell instead of its own card. */
export const useInStatStrip = () => useContext(InStrip);

/**
 * One white box holding a row of numbers, split by thin lines, used in place of a separate card per number.
 * `className` sets the columns, e.g. "grid-cols-2 lg:grid-cols-4".
 */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <InStrip.Provider value={true}>
      <div className={cn("stat-strip no-hover grid overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card", className)}>{children}</div>
    </InStrip.Provider>
  );
}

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

/** A cell of a StatStrip for a ready-made value (money, "12 students", "45%"), with an optional line under it. */
export function StatStripItem({
  label,
  value,
  sub,
  icon,
  tone = "indigo",
  valueClassName,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
  valueClassName?: string;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2">
        {icon && <span className="icon-chip grid h-6 w-6 shrink-0 place-items-center rounded-md sm:h-7 sm:w-7 sm:rounded-lg max-[349px]:hidden [&_svg]:h-3 [&_svg]:w-3 sm:[&_svg]:h-3.5 sm:[&_svg]:w-3.5">{icon}</span>}
        <p className="min-w-0 flex-1 whitespace-nowrap truncate text-[10.5px] font-semibold uppercase leading-tight tracking-tight text-navy-500 sm:text-[12px] sm:tracking-wider" title={label}>
          {label}
        </p>
        {hint && (
          <InfoTip label={`${label}: ${hint}`} align="right" className="ml-auto shrink-0">
            {hint}
          </InfoTip>
        )}
      </div>
      <p className={cn("mt-2 font-display text-2xl font-bold leading-none tabular-nums text-navy-900 sm:mt-2.5", valueClassName)}>{value}</p>
      {sub && <p className="mt-1 break-words text-xs leading-snug text-navy-500">{sub}</p>}
    </>
  );
  const cell = cn("group block min-w-0 px-3 py-2.5 sm:px-5 sm:py-4", TONE_CLASS[tone]);
  return href ? (
    <Link href={href} className={cn(cell, "transition-colors hover:bg-navy-50/60 focus-visible:bg-navy-50 focus-visible:outline-none")}>
      {body}
    </Link>
  ) : (
    <div className={cell}>{body}</div>
  );
}
