"use client";

import { scoreColor } from "@/utils/scoreColor";
import { ScoreScale } from "@/components/charts/ScoreScale";
import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { Award, CheckCircle2, Flame, PlayCircle, Target } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService } from "@/services/insights.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState, Skeleton } from "@/components/common/Feedback";
import { ProgressBar } from "@/components/common/ProgressBar";
import { FirstTimeDashboard } from "@/components/dashboard/FirstTimeDashboard";
import { StatTile } from "@/components/dashboard/StatTile";
import { RecentResults } from "@/components/dashboard/RecentResults";
import { Recommended } from "@/components/dashboard/Recommended";
import { MasteryList } from "@/components/dashboard/MasteryList";
import { LineChart } from "@/components/charts/LineChart";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { BarList } from "@/components/charts/BarList";
import { SERIES } from "@/components/charts/palette";
import { formatDate } from "@/utils/format";
import { Greeting, GreetingChip } from "@/components/dashboard/Greeting";
import { usePrefs } from "@/contexts/PreferencesContext";

const SUBJECT_COLOR: Record<string, string> = { Physics: SERIES[0], Chemistry: SERIES[1], Mathematics: SERIES[2], Biology: SERIES[3], Science: SERIES[1] };

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <CardSkeleton key={i} lines={1} />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <CardSkeleton lines={6} className="lg:col-span-2" />
        <CardSkeleton lines={6} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { href } = useSite();
  const { user } = useAuth();
  const { t } = usePrefs();
  const { data, loading, error, reload } = useAsync(() => insightsService.dashboard(), []);

  if (loading) return <DashboardSkeleton />;
  if (error || !data) return <ErrorState message={error?.message ?? "Couldn’t load your dashboard."} onRetry={reload} />;
  if (data.isFirstTime) return <FirstTimeDashboard name={user?.name ?? "there"} />;

  const goalPct = Math.min(100, (data.weeklyGoal.completed / data.weeklyGoal.target) * 100);

  return (
    <div className="space-y-6">
      <Greeting
        name={user?.name ?? ""}
        subtitle={t("greet.subtitle")}
        chips={
          <>
            <GreetingChip icon={<span className="h-2.5 w-2.5 rounded-full ring-2 ring-white/30" style={{ background: scoreColor(data.skillScore) }} />}>{t("greet.skillScore", { n: data.skillScore })}</GreetingChip>
            {data.streakDays > 0 && <GreetingChip icon={<Flame className="h-3.5 w-3.5 text-accent-300" />}>{t("greet.streak", { n: data.streakDays })}</GreetingChip>}
            <GreetingChip icon={<CheckCircle2 className="h-3.5 w-3.5 text-accent-300" />}>{t("greet.testsDone", { n: data.testsCompleted })}</GreetingChip>
          </>
        }
        action={
          <ButtonLink href={href("/test/start")} size="lg" variant="accent" leftIcon={<PlayCircle className="h-4 w-4" />}>
            {t("greet.startNew")}
          </ButtonLink>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile index={0} label="Overall skill score" value={data.skillScore} valueColor={scoreColor(data.skillScore)} icon={<Award className="h-4.5 w-4.5" />} delta={{ value: data.skillScoreDelta, label: "since last test" }} footer={<ScoreScale value={data.skillScore} />} />
        <StatTile index={1} label="Tests completed" value={data.testsCompleted} icon={<CheckCircle2 className="h-4.5 w-4.5" />} footer={<p className="text-xs text-navy-500">{data.weeklyGoal.completed} this week</p>} />
        <StatTile index={2} label="Average accuracy" value={data.averageAccuracy} format={(v) => `${Math.round(v)}%`} icon={<Target className="h-4.5 w-4.5" />} footer={<ProgressBar value={data.averageAccuracy} label="Average accuracy" />} />
        <StatTile index={3} label="Current streak" value={data.streakDays} format={(v) => `${Math.round(v)} ${Math.round(v) === 1 ? "day" : "days"}`} icon={<Flame className="h-4.5 w-4.5" />} footer={<p className="text-xs text-navy-500">{data.streakDays ? "Keep it going today" : "Take a test today to start one"}</p>} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Skill score over time" subtitle="After each completed test" action={<Link href={href("/skill-score")} className="text-sm font-semibold text-primary-700 hover:underline">Details</Link>} />
          <CardBody>
            {data.skillHistory.length > 1 ? (
              <LineChart ariaLabel="Skill score after each test" data={data.skillHistory.map((h) => ({ label: formatDate(h.date), value: h.score }))} />
            ) : (
              <p className="py-12 text-center text-sm text-navy-500">Complete one more test to see your trend line.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Learning progress" subtitle="Subtopics practised in your subjects" />
          <CardBody className="flex flex-col items-center">
            <ScoreRing value={data.learningProgress} size={150} gradient label="covered" format={(v) => `${Math.round(v)}%`} />
            <div className="mt-6 w-full rounded-xl bg-navy-50 p-4">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-navy-700">Weekly goal</span>
                <span className="tabular-nums text-navy-600">
                  <span className="font-semibold text-navy-900">{data.weeklyGoal.completed}</span>/{data.weeklyGoal.target} tests
                </span>
              </div>
              <ProgressBar value={goalPct} tone={goalPct >= 100 ? "success" : "primary"} className="mt-2" label="Weekly goal progress" />
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent test results" action={<Link href={href("/dashboard/tests")} className="text-sm font-semibold text-primary-700 hover:underline">View all</Link>} />
          <CardBody className="pt-2">
            <RecentResults items={data.recentResults} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recommended for you" subtitle="Based on your latest results" />
          <CardBody>
            {data.recommended.length ? <Recommended items={data.recommended} /> : <p className="text-sm text-navy-500">Recommendations appear after a few tests.</p>}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Subject performance" subtitle="Average accuracy per subject" />
          <CardBody>
            <BarList items={data.subjectPerformance.map((s) => ({ label: s.subject, value: s.accuracy, color: SUBJECT_COLOR[s.subject], tag: `${s.testsTaken} ${s.testsTaken === 1 ? "test" : "tests"}` }))} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Topic mastery" subtitle="Weighted by question difficulty" action={<Link href={href("/skill-score")} className="text-sm font-semibold text-primary-700 hover:underline">All topics</Link>} />
          <CardBody>
            <MasteryList topics={data.topicMastery.slice(0, 5)} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
