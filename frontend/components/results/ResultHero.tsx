"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { scoreColor, scoreTint } from "@/utils/scoreColor";
import type { TestResult } from "@/types/result";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { formatDate } from "@/utils/format";

/** One word for how the test went. */
function verdict(pct: number) {
  if (pct >= 85) return "Outstanding";
  if (pct >= 70) return "Strong";
  if (pct >= 40) return "Building up";
  return "Baseline";
}

/**
 * The result's top card, one compact row: the percentage ring, the test's name, "marks · verdict · date"
 * and a Review button that opens the question-by-question analysis.
 */
export function ResultHero({ result, reviewHref }: { result: TestResult; reviewHref?: string }) {
  // This test's marks as a % of the maximum (a negative total counts as 0).
  const pct = result.maxScore ? (Math.max(0, result.score) / result.maxScore) * 100 : 0;
  const color = scoreColor(pct, 100);
  const ended = result.submitReason === "left_window" ? { text: "Left screen", cls: "text-danger-600" } : result.status === "auto_submitted" ? { text: "Time up", cls: "text-warning-700" } : null;
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2.5 rounded-2xl border border-navy-100 bg-white p-3 shadow-card min-[360px]:gap-3 sm:gap-4 sm:p-4">
      <span className="grid shrink-0 rounded-full" style={{ backgroundColor: scoreTint(pct, 100) }}>
        <span className="grid min-[360px]:hidden">
          <ScoreRing value={pct} max={100} size={44} stroke={4} track="transparent" format={(v) => `${Math.round(v)}%`} />
        </span>
        <span className="hidden min-[360px]:grid sm:hidden">
          <ScoreRing value={pct} max={100} size={52} stroke={5} track="transparent" format={(v) => `${Math.round(v)}%`} />
        </span>
        <span className="hidden sm:grid">
          <ScoreRing value={pct} max={100} size={64} stroke={6} track="transparent" format={(v) => `${Math.round(v)}%`} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] font-semibold text-navy-900 sm:text-[17px]" title={result.title}>
          {result.title}
        </h1>
        <p className="mt-0.5 truncate text-[12px] text-navy-500 min-[360px]:text-[12.5px] sm:text-[13px]">
          <span className="tabular-nums">
            {Math.max(0, result.score)}/{result.maxScore}
          </span>
          {" · "}
          <span style={{ color }}>{verdict(pct)}</span>
          {ended && (
            <>
              {" · "}
              <span className={ended.cls}>{ended.text}</span>
            </>
          )}
          {" · "}
          {formatDate(result.submittedAt, { day: "numeric", month: "short" })}
        </p>
      </div>
      {reviewHref && (
        <Link href={reviewHref} className="shrink-0 rounded-full border border-navy-200 bg-white px-2.5 py-1 text-[12px] min-[360px]:px-3.5 min-[360px]:py-1.5 min-[360px]:text-[13px] font-semibold text-navy-800 shadow-sm transition hover:border-navy-300 hover:bg-navy-50 print:hidden">
          Review
        </Link>
      )}
    </motion.section>
  );
}
