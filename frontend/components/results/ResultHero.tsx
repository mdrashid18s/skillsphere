"use client";

import { scoreColor } from "@/utils/scoreColor";
import { motion } from "framer-motion";
import { AlertTriangle, Clock3, Sparkles } from "lucide-react";
import type { TestResult } from "@/types/result";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { Badge } from "@/components/common/Badge";
import { formatDate } from "@/utils/format";

function headline(pct: number): { title: string; body: string } {
  if (pct >= 85) return { title: "Outstanding work!", body: "You’re well ahead on this topic — expect a tougher mix next time." };
  if (pct >= 70) return { title: "Strong performance", body: "Solid command of the material. A few gaps left to close." };
  if (pct >= 40) return { title: "Good effort — you’re building up", body: "You’re getting there. Focus on the areas below to level up." };
  return { title: "A useful baseline", body: "Every expert started here. Review the explanations and try again." };
}

export function ResultHero({ result }: { result: TestResult }) {
  // This test's marks as a % of the maximum (a negative total counts as 0).
  const pct = result.maxScore ? (Math.max(0, result.score) / result.maxScore) * 100 : 0;
  const h = headline(pct);
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:rounded-3xl sm:p-8">
      <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-violet-100/70 blur-3xl" aria-hidden />
      <div className="absolute -bottom-24 left-10 h-60 w-60 rounded-full bg-accent-100/60 blur-3xl" aria-hidden />
      {/* Phones: a small ring beside the headline and score; tablets: stacked and centred; desktop: side by side. */}
      <div className="relative flex items-center gap-3.5 min-[360px]:gap-4 sm:flex-col sm:gap-8 md:flex-row">
        <div className="relative shrink-0">
          <span className="sm:hidden">
            <ScoreRing value={Math.max(0, result.score)} max={result.maxScore} size={104} stroke={9} scoreColored label={`of ${result.maxScore}`} />
          </span>
          <span className="hidden sm:block">
            <ScoreRing value={Math.max(0, result.score)} max={result.maxScore} size={188} stroke={14} scoreColored label={`of ${result.maxScore} marks`} />
          </span>
          {pct >= 70 &&
            [0, 1, 2, 3, 4, 5].map((i) => (
              <motion.span
                key={i}
                className="absolute left-1/2 top-1/2 h-2 w-2 rounded-full"
                style={{ backgroundColor: ["#252e40", "#1C2541", "#1C2541"][i % 3] }}
                initial={{ x: 0, y: 0, opacity: 0 }}
                animate={{ x: Math.cos((i / 6) * Math.PI * 2) * 120, y: Math.sin((i / 6) * Math.PI * 2) * 120, opacity: [0, 1, 0] }}
                transition={{ duration: 1.4, delay: 1.2 }}
                aria-hidden
              />
            ))}
        </div>
        <div className="min-w-0 flex-1 text-left sm:text-center md:text-left">
          <div className="flex flex-wrap gap-1.5 sm:justify-center sm:gap-2 md:justify-start">
            <Badge tone="primary">{result.labels.category}</Badge>
            {result.submitReason === "left_window" ? (
              <Badge tone="danger" icon={<AlertTriangle className="h-3 w-3" />}>
                Auto-submitted: left the test screen
              </Badge>
            ) : (
              result.status === "auto_submitted" && (
                <Badge tone="warning" icon={<Clock3 className="h-3 w-3" />}>
                  Auto-submitted at time limit
                </Badge>
              )
            )}
          </div>
          <h1 className="mt-2 text-[17px] font-bold leading-snug text-navy-900 sm:mt-3 sm:text-2xl md:text-[28px]">{h.title}</h1>
          {/* Phones: the score in one plain line under the headline. */}
          <p className="mt-1 text-[13px] text-navy-500 sm:hidden">
            <span className="font-display text-[15px] font-bold" style={{ color: scoreColor(pct, 100) }}>
              {Number(pct.toFixed(1))}%
            </span>
            {` · ${Math.max(0, result.score)}/${result.maxScore} marks`}
          </p>
          <p className="mt-1.5 hidden max-w-lg text-navy-500 sm:block">{h.body}</p>
          <p className="mt-4 hidden text-sm text-navy-600 sm:block">
            <span className="font-semibold text-navy-900">{result.title}</span>
            <span className="text-navy-400"> · {formatDate(result.submittedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
          </p>
          <div className="mt-5 hidden items-center gap-2 rounded-xl bg-gradient-to-r from-primary-50 to-violet-50 px-4 py-2.5 ring-1 ring-primary-100 sm:inline-flex">
            <Sparkles className="h-4 w-4 text-violet-600" />
            <span className="text-sm text-navy-700">
              Percentage{" "}
              <span className="font-display font-bold" style={{ color: scoreColor(pct, 100) }}>
                {Number(pct.toFixed(1))}%
              </span>
              <span className="ml-1 text-navy-500">
                · {Math.max(0, result.score)} of {result.maxScore} marks
              </span>
            </span>
          </div>
        </div>
      </div>
      {/* Phones: the note and the test's name under the score row, full width. */}
      <div className="relative mt-3.5 border-t border-navy-100 pt-3 sm:hidden">
        <p className="text-[13px] leading-relaxed text-navy-500">{h.body}</p>
        <p className="mt-1.5 text-[13px] text-navy-600">
          <span className="font-semibold text-navy-900">{result.title}</span>
          <span className="text-navy-400"> · {formatDate(result.submittedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
        </p>
      </div>
    </motion.section>
  );
}
