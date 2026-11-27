"use client";

import { useSite } from "@/contexts/SiteContext";
import { BarChart3 } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testService } from "@/services/test.service";
import { insightsService } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { LineChart } from "@/components/charts/LineChart";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { BarList } from "@/components/charts/BarList";
import { STATUS, SERIES, masteryTone } from "@/components/charts/palette";
import { formatDate, formatDuration } from "@/utils/format";

export default function PerformancePage() {
  const { href } = useSite();
  const tests = useAsync(() => testService.list(), []);
  const dash = useAsync(() => insightsService.dashboard(), []);

  const loading = tests.loading || dash.loading;
  const error = tests.error ?? dash.error;
  const done = (tests.data ?? []).filter((t) => t.status !== "in_progress").reverse();

  return (
    <>
      <PageHeader title="Performance" description="How your accuracy, scores and pace are trending." />
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <CardSkeleton lines={6} />
          <CardSkeleton lines={6} />
        </div>
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => { tests.reload(); dash.reload(); }} />
      ) : done.length === 0 ? (
        <Card>
          <EmptyState icon={<BarChart3 className="h-5 w-5" />} title="Your analytics will live here" description="Complete a test to see accuracy trends, score history and subject breakdowns." action={<ButtonLink href={href("/test/start")} variant="accent">Start a test</ButtonLink>} />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="lg:col-span-2">
            <CardHeader title="Accuracy per test" subtitle="Correct ÷ attempted" />
            <CardBody>
              <LineChart ariaLabel="Accuracy per test" yMin={0} yMax={100} format={(v) => `${Math.round(v)}%`} color={SERIES[1]} data={done.map((t) => ({ label: formatDate(t.submittedAt ?? t.startedAt), value: t.accuracy, detail: t.subject }))} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Score per test" subtitle="Out of 200 (+4 / −1 marking)" />
            <CardBody>
              <ColumnChart ariaLabel="Score per test" max={200} data={done.map((t) => ({ label: formatDate(t.submittedAt ?? t.startedAt), value: Math.max(0, t.score) }))} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Time used per test" subtitle="Minutes of the 60 available" />
            <CardBody>
              <ColumnChart ariaLabel="Minutes used per test" max={60} format={(v) => `${Math.round(v)}m`} data={done.map((t) => ({ label: formatDate(t.submittedAt ?? t.startedAt), value: t.durationSeconds / 60, color: SERIES[2] }))} />
              <p className="mt-3 text-xs text-navy-500">Average: {formatDuration(done.reduce((s, t) => s + t.durationSeconds, 0) / done.length)}</p>
            </CardBody>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title="Topic mastery" subtitle="All practised subtopics" />
            <CardBody className="grid gap-x-10 sm:grid-cols-2">
              {(() => {
                const items = (dash.data?.topicMastery ?? []).map((t) => ({ label: t.topic, value: t.mastery, color: STATUS[masteryTone(t.mastery)], meta: t.subject }));
                const half = Math.ceil(items.length / 2);
                // Two balanced columns so the card does not leave half its width empty.
                return (
                  <>
                    <BarList items={items.slice(0, half)} />
                    {items.length > half && <BarList items={items.slice(half)} />}
                  </>
                );
              })()}
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
