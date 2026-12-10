"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type Progress, type ProgressBand } from "@/services/insights.service";
import { Card } from "@/components/common/Card";
import { CardSkeleton } from "@/components/common/Feedback";
import { formatOneDecimal } from "@/utils/format";
import { cn } from "@/utils/cn";

export const BAND: Record<ProgressBand, { label: string; dot: string; text: string }> = {
  proficient: { label: "Proficient", dot: "bg-emerald-600", text: "text-emerald-700" },
  progressing: { label: "Progressing", dot: "bg-amber-500", text: "text-amber-700" },
  attention: { label: "Needs attention", dot: "bg-danger-500", text: "text-danger-600" },
};

/** Soft pill per band (subject list). */
const PILL: Record<ProgressBand, string> = {
  proficient: "bg-emerald-50 text-emerald-700",
  progressing: "bg-amber-50 text-amber-700",
  attention: "bg-danger-50 text-danger-700",
};

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${formatOneDecimal(v)}%`);

/** Link to start a test in one subject of the student's course. */
export function practiseHref(p: Progress, subjectId: string): string {
  if (!p.course) return "/test/start";
  const q = new URLSearchParams({ category: p.course.category, [p.course.category === "class" ? "classId" : "examId"]: p.course.id, subjectId });
  return `/test/start?${q.toString()}`;
}

/**
 * Subject list: one row per subject with its percentage bar, band, tests taken and topics to look at.
 * Each row opens the subject's page. Used on the dashboard and the Performance page.
 * Loads the progress itself unless it is passed in.
 */
export function SubjectPerformance({ progress }: { progress?: Progress }) {
  const loaded = useAsync(() => (progress ? Promise.resolve(progress) : insightsService.progress()), [progress]);
  const p = progress ?? loaded.data;

  if (!p) return loaded.loading ? <CardSkeleton lines={4} /> : null;
  if (!p.subjects.length) return null;

  return (
    <Card className="no-hover p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-navy-900">Subject performance</h2>
        <span className="text-xs text-navy-500">{p.course?.name ? `${p.course.name} · all tests` : "all tests"}</span>
      </div>

      {/* Small cards: two side by side (more on wide screens). */}
      <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
        {p.subjects.map((s) => {
          const band = BAND[s.band];
          return (
            <li key={s.id}>
              <Link
                href={`/dashboard/performance/subjects/${s.id}`}
                className="group flex h-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-navy-100 px-3 py-3 transition sm:flex-nowrap sm:px-3.5 hover:border-accent-400 hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-navy-50 font-display text-xs font-bold text-navy-700 transition group-hover:bg-accent-400 group-hover:text-white">
                  {s.name.slice(0, 2)}
                </span>

                <div className="order-last min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1">
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                    <p className="min-w-0 break-words text-[13.5px] font-semibold leading-snug text-navy-900 sm:truncate sm:text-sm">{s.name}</p>
                    <p className="shrink-0 font-display text-sm font-bold tabular-nums text-navy-900">{pct(s.score)}</p>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-100">
                    <div className={cn("h-full rounded-full", band.dot)} style={{ width: `${Math.max(s.score > 0 ? 2 : 0, Math.min(100, s.score))}%` }} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-navy-500 sm:flex-nowrap sm:truncate">
                    <span className={cn("rounded-full px-1.5 py-px font-semibold", PILL[s.band])}>{band.label}</span>
                    <span>{`${s.tests} ${s.tests === 1 ? "test" : "tests"}`}</span>
                  </p>
                </div>

                <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-navy-300 transition sm:ml-0 group-hover:translate-x-0.5 group-hover:text-navy-700" />
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-xs text-navy-400">Proficient 80% and above · Progressing 60–79% · Needs attention below 60%</p>
    </Card>
  );
}
