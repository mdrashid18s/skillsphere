"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, CheckCircle2, CircleDashed, Clock, Target, XCircle } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import type { TestResult } from "@/types/result";
import { formatDuration, formatOneDecimal } from "@/utils/format";

/** `linked={false}`: plain cards (an admin reading a student's result has no student pages to open). */
export function ResultStats({ result, attemptId, linked = true }: { result: TestResult; attemptId?: string; linked?: boolean }) {
  const { href } = useSite();
  const id = attemptId ?? result.attemptId;
  const baseReport = `/dashboard/performance?view=detailed&attemptId=${encodeURIComponent(id)}`;
  const pct = result.maxScore > 0 ? (Math.max(0, result.score) / result.maxScore) * 100 : 0;
  // The test's own marking (never assumed +4 / −1).
  const m = result.marks;
  const lost = m ? Math.abs(m.fromWrong) : null;
  const wrongSub =
    lost === null
      ? ""
      : lost > 0
        ? `−${lost} marks`
        : m && m.negative === 0
          ? "No negative marks"
          : "0 marks";
  const items = [
    {
      label: "Correct",
      value: String(result.correct),
      icon: CheckCircle2,
      tone: "tone-success",
      sub: m ? `+${m.fromCorrect} marks` : "",
      to: href(`${baseReport}&filter=correct#question-detail`),
    },
    {
      label: "Incorrect",
      value: String(result.incorrect),
      icon: XCircle,
      tone: "tone-danger",
      // Partly right multiple-correct answers are counted here but may have earned marks.
      sub: result.partial && m ? `${wrongSub} · +${m.fromPartial} for ${result.partial} partly correct` : wrongSub,
      to: href(`${baseReport}&filter=wrong#question-detail`),
    },
    {
      label: "Unattempted",
      value: String(result.unattempted),
      icon: CircleDashed,
      tone: "tone-orange",
      sub: "0 marks",
      to: href(`${baseReport}&filter=blank#question-detail`),
    },
    {
      label: "Percentage",
      value: `${formatOneDecimal(pct)}%`,
      icon: Target,
      tone: "tone-violet",
      sub: `${result.score} of ${result.maxScore} marks`,
      to: href(baseReport),
    },
    {
      label: "Time taken",
      value: formatDuration(result.timeTakenSeconds),
      icon: Clock,
      tone: "tone-info",
      sub: `of ${result.durationSeconds / 60} min`,
      to: href(baseReport),
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
      {items.map((it, i) => (
        <motion.div key={it.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.06 }}>
          {linked ? (
            <Link
              href={it.to}
              title={`View ${it.label.toLowerCase()} details`}
              className={`group block h-full rounded-2xl border border-navy-100 bg-white p-3 shadow-card sm:p-3.5 transition hover:-translate-y-0.5 hover:border-[color:var(--tone-solid)] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--tone-ring)] ${it.tone}`}
            >
              <StatBody it={it} linked />
            </Link>
          ) : (
            <div className={`h-full rounded-2xl border border-navy-100 bg-white p-3 shadow-card sm:p-3.5 ${it.tone}`}>
              <StatBody it={it} />
            </div>
          )}
        </motion.div>
      ))}
    </div>
  );
}

/** Icon and label on one line, then the figure and how it adds up. */
function StatBody({ it, linked = false }: { it: { label: string; value: string; icon: typeof Clock; tone: string; sub: string }; linked?: boolean }) {
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg sm:rounded-xl">
          <it.icon className="h-4 w-4" />
        </span>
        <p className="min-w-0 flex-1 text-[13px] font-semibold leading-tight text-navy-600 group-hover:text-navy-900 max-[359px]:text-[12px] sm:text-sm">{it.label}</p>
        {linked && <ArrowUpRight className="hidden h-4 w-4 shrink-0 self-start text-navy-300 sm:block transition group-hover:text-[color:var(--tone-fg)] print:hidden" aria-hidden />}
      </div>
      <p className="mt-2 font-display text-[21px] font-bold leading-none tabular-nums text-navy-900 sm:mt-2.5 sm:text-2xl">{it.value}</p>
      {it.sub && <p className="mt-1 text-[11.5px] leading-snug text-navy-400 sm:text-xs">{it.sub}</p>}
    </>
  );
}
