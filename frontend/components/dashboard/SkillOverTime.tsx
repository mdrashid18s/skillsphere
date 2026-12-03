"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { TrendingDown, X } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { LineChart } from "@/components/charts/LineChart";
import { formatDate, formatOneDecimal } from "@/utils/format";
import type { SkillHistoryPoint } from "@/types/skill";

/** A test's own marks % (older responses only carry the running overall). */
const testPct = (h: SkillHistoryPoint) => Number(h.testPercent ?? h.score ?? 0);

/** A flash alert above the graph whenever the student's graph drops (either on the latest test or remaining below an earlier peak). The student can close it. */
function DropFlash({ history }: { history: SkillHistoryPoint[] }) {
  const [closed, setClosed] = useState(false);
  if (history.length < 2) return null;

  const scores = history.map(testPct).map((v) => (Number.isFinite(v) ? v : 0));
  const prev = scores[scores.length - 2];
  const last = scores[scores.length - 1];
  const prevMax = Math.max(...scores.slice(0, -1));

  let text = "";
  if (prev > last) {
    text = `Your last test scored ${formatOneDecimal(prev - last)}% lower than the one before.`;
  } else if (last <= prev && prevMax > last) {
    text = `Your score is still ${formatOneDecimal(prevMax - last)}% below your best test (${formatOneDecimal(prevMax)}%).`;
  } else {
    return null;
  }

  return (
    <AnimatePresence>
      {!closed && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          className="mb-4 flex items-center gap-3 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5"
        >
          <motion.span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-danger-100 text-danger-700"
            animate={{ scale: [1, 1.12, 1] }}
            transition={{ duration: 1.2, repeat: 2, ease: "easeInOut" }}
          >
            <TrendingDown className="h-4 w-4" />
          </motion.span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-navy-700">
            <span className="inline-flex items-center rounded-md bg-danger-100 px-2 py-0.5 text-xs font-bold text-danger-700">
              Needs attention
            </span>
            <span>{text}</span>
          </div>
          <button type="button" onClick={() => setClosed(true)} className="shrink-0 rounded-lg p-1 text-navy-400 hover:bg-danger-100 hover:text-navy-700" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * "Percentage in each test" (Dashboard and Performance → Overview): one point per test with the
 * percentage scored in that test only. No averages (neither the running overall nor the class average).
 */
export function SkillOverTime({
  history,
  detailsHref,
  onDetails,
  courseName,
}: {
  history: SkillHistoryPoint[];
  /** "Details" as a link (Dashboard) … */
  detailsHref?: string;
  /** … or as a button (switches the Performance tab). */
  onDetails?: () => void;
  /** Active course or class name (e.g. "Class 2"). */
  courseName?: string | null;
}) {
  const scores = history.map(testPct).map((v) => (Number.isFinite(v) ? v : 0));
  const last = scores[scores.length - 1] ?? 0;
  const best = scores.length ? Math.max(...scores) : 0;
  const details = detailsHref ? (
    <Link href={detailsHref} className="text-sm font-semibold text-primary-700 hover:underline">
      Details
    </Link>
  ) : onDetails ? (
    <button onClick={onDetails} className="text-sm font-semibold text-primary-700 hover:underline">
      Details
    </button>
  ) : null;

  const prefix = courseName ? `${courseName} · ` : "";

  return (
    <Card className="no-hover">
      <CardHeader
        title="Percentage in each test"
        subtitle={
          history.length <= 1
            ? `${prefix}Test 1 · ${formatOneDecimal(last)}%`
            : `${prefix}${history.length} tests · last test ${formatOneDecimal(last)}% · best ${formatOneDecimal(best)}%`
        }
        action={details}
      />
      <CardBody>
        <DropFlash history={history} />
        {history.length > 0 ? (
          <LineChart
            ariaLabel="Percentage scored in each test"
            yMin={0}
            yMax={100}
            format={(v) => `${formatOneDecimal(v)}%`}
            data={history.map((h, i) => {
              const change = i > 0 ? scores[i] - scores[i - 1] : 0;
              return {
                label: `Test ${h.testNumber ?? i + 1}`,
                value: scores[i],
                detail: `${formatDate(h.date)}${i > 0 && change !== 0 ? ` · ${change > 0 ? "+" : ""}${formatOneDecimal(change)}% vs previous test` : ""}`,
              };
            })}
          />
        ) : (
          <p className="py-12 text-center text-sm text-navy-500">Take your first test to see your performance graph.</p>
        )}
      </CardBody>
    </Card>
  );
}
