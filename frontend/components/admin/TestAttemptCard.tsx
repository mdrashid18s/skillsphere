import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { scoreColor } from "@/utils/scoreColor";
import { cn } from "@/utils/cn";

/** The day a test was taken, short enough to sit beside the marks: Today, Yesterday or 8 Dec 2026. */
export const attemptDayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const attemptTimeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** A small grey chip in a test card (subject, time, duration, mode). */
export function AttemptChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center whitespace-nowrap rounded-md bg-navy-50 px-1.5 py-0.5 text-[11px] font-medium text-navy-600">{children}</span>;
}

/** The marks % in a ring, coloured by the score. */
export function MiniRing({ pct }: { pct: number }) {
  const size = 48;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = scoreColor(pct, 100);
  return (
    <span className="relative grid h-12 w-12 shrink-0 place-items-center" role="img" aria-label={`${Math.round(pct)}% marks`}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E8ECF3" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} />
      </svg>
      <span className="relative text-[12px] font-bold tabular-nums" style={{ color }}>
        {Math.round(pct)}%
      </span>
    </span>
  );
}

/** Shared attempt summary card used across Tests Taken and Student Profile Tests tab. */
export function TestAttemptCard({
  href,
  title,
  pct,
  inProgress = false,
  summaryText,
  dateIso,
  chips,
  trailing,
}: {
  href: string;
  title: string;
  pct: number | null;
  inProgress?: boolean;
  summaryText: string;
  dateIso: string;
  chips?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-2xl border border-navy-100 bg-white p-3 shadow-sm transition hover:border-navy-200 hover:shadow-card active:bg-primary-50/50 sm:gap-4 sm:p-3.5"
    >
      {pct != null ? (
        <MiniRing pct={pct} />
      ) : (
        <span
          className={cn(
            "grid h-12 w-12 shrink-0 place-items-center rounded-full border-[5px] text-[11px] font-bold",
            inProgress ? "border-info-100 text-info-700" : "border-navy-100 text-navy-400",
          )}
        >
          {inProgress ? "Live" : "—"}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold leading-snug text-navy-900 group-hover:text-royal-700 sm:text-[15px]" title={title}>
          {title}
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs tabular-nums text-navy-500">
          <span className="min-w-0 truncate">{summaryText}</span>
          <span className="shrink-0 font-medium text-navy-400">· {attemptDayLabel(dateIso)}</span>
        </p>
        {chips && <div className="mt-1.5 flex flex-wrap items-center gap-1">{chips}</div>}
      </div>
      {trailing}
      <ChevronRight className="h-4 w-4 shrink-0 text-navy-300 group-hover:text-royal-600" aria-hidden />
    </Link>
  );
}
