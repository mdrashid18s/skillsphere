"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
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
      <div className="flex min-h-7 items-center gap-2">
        {/* The icon is dropped on the smallest phones (under 360px) so the label isn't squeezed to a word per line. */}
        {icon && <span className="icon-chip grid h-7 w-7 shrink-0 max-[359px]:hidden place-items-center rounded-lg [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span>}
        <p className="min-w-0 break-words text-[11.5px] font-semibold uppercase leading-tight tracking-wide text-navy-500 sm:line-clamp-2 sm:text-[12px] sm:tracking-wider" title={label}>
          {label}
        </p>
        {hint && (
          <span className="ml-auto shrink-0 self-start text-navy-300 hover:text-navy-500" title={hint} aria-label={hint}>
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <p className={cn("mt-3 font-display text-2xl font-bold leading-none tabular-nums text-navy-900", valueClassName)}>{value}</p>
      {sub && <p className="mt-1.5 break-words text-xs leading-snug text-navy-500">{sub}</p>}
    </>
  );
  // Phones: tighter padding so two cells side by side keep room for their labels (they wrap, never cut).
  const cell = cn("group block min-w-0 px-3.5 py-3.5 sm:px-5 sm:py-4", TONE_CLASS[tone]);
  return href ? (
    <Link href={href} className={cn(cell, "transition-colors hover:bg-navy-50/60 focus-visible:bg-navy-50 focus-visible:outline-none")}>
      {body}
    </Link>
  ) : (
    <div className={cell}>{body}</div>
  );
}
