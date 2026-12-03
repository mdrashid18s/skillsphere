"use client";

import { useSite } from "@/contexts/SiteContext";
import { useParams } from "next/navigation";
import { ArrowUpRight, Sparkles, Download, FileSearch, RotateCcw, ThumbsUp, TrendingUp, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { resultService } from "@/services/result.service";
import { testService } from "@/services/test.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { SubscribeBanner } from "@/components/subscription/SubscribeBanner";
import { subscriptionService } from "@/services/subscription.service";
import { CardSkeleton, ErrorState, Skeleton } from "@/components/common/Feedback";
import { ResultHero } from "@/components/results/ResultHero";
import { ResultStats } from "@/components/results/ResultStats";
import { TopicTable } from "@/components/results/TopicTable";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { BarList } from "@/components/charts/BarList";
import { SERIES } from "@/components/charts/palette";
import { selectionToQuery } from "@/utils/selection";

const DIFF_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

export default function ResultPage() {
  const { href } = useSite();
  const { attemptId } = useParams<{ attemptId: string }>();
  const { data: result, loading, error, reload } = useAsync(() => resultService.get(attemptId), [attemptId]);
  const { data: attempt } = useAsync(() => testService.get(attemptId), [attemptId]);
  const { data: access } = useAsync(() => subscriptionService.summary(), [attemptId]);

  if (loading)
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 rounded-3xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <CardSkeleton lines={5} />
      </div>
    );
  if (error || !result) return <ErrorState message={error?.message ?? "Result not found."} onRetry={reload} />;

  const retakeHref = attempt ? href(`/test/start?${selectionToQuery(attempt.selection)}`) : href("/test/start");

  return (
    <div className="space-y-6">
      <ResultHero result={result} />
      <ResultStats result={result} />

      {access && access.freeRemaining <= 0 && !access.active.length ? (
        <SubscribeBanner pending={access.pending.length > 0} className="mb-0 print:hidden" />
      ) : access && access.freeRemaining > 0 && attempt?.access?.paidWith === "free" ? (
        <p className="flex flex-wrap items-center gap-2 rounded-2xl border border-success-500/20 bg-success-50 px-4 py-3 text-sm text-success-700 print:hidden">
          <Sparkles className="h-4 w-4" />
          <b>{access.freeRemaining}</b> of {access.freeTestLimit} free tests left. Keep practising!
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row print:hidden">
        <ButtonLink href={href(`/results/${attemptId}/analysis`)} size="lg" leftIcon={<FileSearch className="h-4 w-4" />}>
          View Detailed Analysis
        </ButtonLink>
        <ButtonLink href={href(`/results/${attemptId}/report`)} size="lg" variant="accent" leftIcon={<Users className="h-4 w-4" />}>
          Compare with class
        </ButtonLink>
        <ButtonLink href={retakeHref} size="lg" variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />}>
          Retake Test
        </ButtonLink>
        <Button size="lg" variant="ghost" className="sm:ml-auto" leftIcon={<Download className="h-4 w-4" />} onClick={() => window.print()}>
          Download PDF
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Performance through the paper" subtitle="Score per block of 10 questions (questions get harder as you go)" />
          <CardBody>
            <ColumnChart ariaLabel="Score per block of ten questions" max={100} format={(v) => `${Math.round(v)}%`} data={result.progression.map((p) => ({ label: p.label, value: p.accuracy, color: SERIES[0] }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="By difficulty" subtitle="Correct out of total questions" />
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

      <div className="grid gap-6 lg:grid-cols-2">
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
              <p className="text-sm text-navy-500">No topic crossed 70% score (with at least 3 attempts) this time — keep at it.</p>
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
              <p className="text-sm text-navy-500">No weak spots stood out. Try a harder topic next.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Topic-wise performance" subtitle="How you did in each topic of this test" />
        <CardBody>
          <TopicTable rows={result.topicPerformance} />
        </CardBody>
      </Card>
      <p className="text-center text-xs text-navy-400">Scores here are practice indicators, not official academic grades.</p>
    </div>
  );
}
