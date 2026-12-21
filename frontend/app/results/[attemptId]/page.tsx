"use client";

import { useSite } from "@/contexts/SiteContext";
import { ArrowUpRight, Sparkles, FileSearch, ThumbsUp, TrendingUp, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { resultService } from "@/services/result.service";
import { testService } from "@/services/test.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { SubscribeBanner } from "@/components/subscription/SubscribeBanner";
import { subscriptionService } from "@/services/subscription.service";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { ResultHero } from "@/components/results/ResultHero";
import { ResultStats } from "@/components/results/ResultStats";
import { TopicTable } from "@/components/results/TopicTable";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { BarList } from "@/components/charts/BarList";
import { SERIES } from "@/components/charts/palette";
import { RetakeButton } from "@/components/results/RetakeButton";
import { useRef } from "react";
import { DownloadPdfButton } from "@/components/common/DownloadPdfButton";
import { pdfFileName } from "@/utils/pagePdf";
import { PointsPopup } from "@/components/badges/Badges";
import { useRouteParams } from "@/hooks/useRouteParams";

const DIFF_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

export default function ResultPage() {
  const { href } = useSite();
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  const { data: result, loading, error, reload } = useAsync(() => resultService.get(attemptId), [attemptId]);
  const { data: attempt } = useAsync(() => testService.get(attemptId), [attemptId]);
  const { data: access } = useAsync(() => subscriptionService.summary(), [attemptId]);
  // The cards below go into the PDF (buttons and banners are left out).
  const pageRef = useRef<HTMLDivElement>(null);

  if (loading) return <CardSkeleton label="Loading result…" />;
  if (error || !result) return <ErrorState message={error?.message ?? "Result not found."} onRetry={reload} />;

  return (
    <>
      {/* Points earned by this test: a 2-second popup (kept out of the PDF). */}
      <PointsPopup />
      <div ref={pageRef} className="space-y-4">
        <ResultHero result={result} reviewHref={href(`/results/${attemptId}/analysis`)} />
        <ResultStats result={result} attemptId={attemptId} />

        {access && access.freeRemaining <= 0 && !access.active.length ? (
          <SubscribeBanner pending={access.pending.length > 0} className="mb-0 print:hidden" />
        ) : access && access.freeRemaining > 0 && attempt?.access?.paidWith === "free" ? (
          <p className="flex flex-wrap items-center gap-2 rounded-2xl border border-success-500/20 bg-success-50 px-4 py-3 text-sm text-success-700 print:hidden">
            <Sparkles className="h-4 w-4" />
            <b>{access.freeRemaining}</b> of {access.freeTestLimit} free tests left. Keep practising!
          </p>
        ) : null}

        {/* Phones: the analysis button full width, Compare and Retake side by side, the PDF last. */}
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-row sm:flex-wrap sm:gap-3 print:hidden max-sm:[&>*:first-child]:col-span-2 max-sm:[&>*:last-child]:col-span-2 max-sm:[&>*]:min-w-0 max-sm:[&>*]:px-3">
          <ButtonLink href={href(`/results/${attemptId}/analysis`)} size="lg" leftIcon={<FileSearch className="h-4 w-4" />}>
            View Detailed Analysis
          </ButtonLink>
          <ButtonLink href={href(`/results/${attemptId}/report`)} size="lg" variant="accent" leftIcon={<Users className="h-4 w-4" />}>
            <span className="sm:hidden">Compare</span>
            <span className="hidden sm:inline">Compare with class</span>
          </ButtonLink>
          <RetakeButton attempt={attempt} />
          <DownloadPdfButton size="lg" variant="ghost" className="sm:ml-auto" target={pageRef} fileName={pdfFileName(attempt?.title ?? "Test result", "result")} />
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Performance through the paper" subtitle="Per 10 questions" />
            <CardBody>
              <ColumnChart ariaLabel="Score per block of ten questions" max={100} format={(v) => `${Math.round(v)}%`} data={result.progression.map((p) => ({ label: p.label, value: p.accuracy, color: SERIES[0] }))} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="By difficulty" subtitle="Correct vs total" />
            <CardBody>
              <BarList
                format={(v) => `${Math.round(v)}%`}
                items={result.difficultyPerformance.map((d, i) => ({
                  label: DIFF_LABEL[d.difficulty],
                  value: d.total ? (d.correct / d.total) * 100 : 0,
                  color: SERIES[i] ?? SERIES[0],
                  tag: `${d.correct}/${d.total}`,
                }))}
              />
            </CardBody>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Strengths" action={<ThumbsUp className="h-5 w-5 text-success-600" />} />
            <CardBody>
              {result.strengths.length ? (
                <ul className="space-y-2">
                  {result.strengths.map((s) => (
                    <li key={s} className="flex items-center gap-3 rounded-xl bg-success-50 px-4 py-3 text-sm font-medium text-success-700">
                      <span className="h-2 w-2 rounded-full bg-success-500" /> {s}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-navy-500">No strong topics yet</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Areas to improve" action={<TrendingUp className="h-5 w-5 text-warning-600" />} />
            <CardBody>
              {result.improvements.length ? (
                <ul className="space-y-2">
                  {result.improvements.map((s) => (
                    <li key={s} className="flex items-center justify-between gap-3 rounded-xl bg-warning-50 px-4 py-3 text-sm font-medium text-warning-700">
                      <span className="flex items-center gap-3">
                        <span className="h-2 w-2 rounded-full bg-warning-500" /> {s}
                      </span>
                      <ArrowUpRight className="h-4 w-4" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-navy-500">No weak spots</p>
              )}
            </CardBody>
          </Card>
        </div>

        <Card>
          <CardHeader title="Topic-wise performance" subtitle="Topic-wise score" />
          <CardBody>
            <TopicTable rows={result.topicPerformance} />
          </CardBody>
        </Card>
        <p className="text-center text-xs text-navy-400">Practice scores only</p>
      </div>
    </>
  );
}
