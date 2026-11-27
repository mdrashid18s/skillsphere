"use client";

import { scoreColor } from "@/utils/scoreColor";
import { ScoreScale } from "@/components/charts/ScoreScale";
import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { Award, CheckCircle2, FileClock, Flame, PlayCircle, Target } from "lucide-react";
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
import { StudentCoursesSection } from "@/components/dashboard/StudentCoursesSection";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";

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
  const { user, profile } = useAuth();
  const { t } = usePrefs();
  const { data, loading, error, reload } = useAsync(() => insightsService.dashboard(), []);

  if (loading) return <DashboardSkeleton />;
  if (error || !data) {
    const isUnverified = error?.message?.toLowerCase().includes("verify your email");
    if (isUnverified) {
      return (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/50 p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 text-amber-800 grid place-items-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6 text-amber-700" />
          </div>
          <h2 className="text-xl font-bold text-navy-900 font-display">Email Verification Required</h2>
          <p className="mt-2 text-sm text-navy-600 leading-relaxed">
            Your account ({user?.email || "student"}) is almost ready. Please verify your email to access tests, papers and reports.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href={`/verify-email?email=${encodeURIComponent(user?.email || "")}`} variant="accent" className="font-bold">
              Verify Email Now
            </ButtonLink>
            <button
              type="button"
              onClick={reload}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-navy-600 border border-navy-200 bg-white hover:bg-navy-50 cursor-pointer"
            >
              I already verified · Refresh
            </button>
          </div>
        </div>
      );
    }
    return <ErrorState message={error?.message ?? "Couldn’t load your dashboard."} onRetry={reload} />;
  }
  if (data.isFirstTime) return <FirstTimeDashboard name={user?.name ?? "there"} />;

  const goalPct = Math.min(100, (data.weeklyGoal.completed / data.weeklyGoal.target) * 100);

  return (
    <div className="space-y-6">
      <Greeting
        name={user?.name ?? ""}
        subtitle={t("greet.subtitle")}
        aside={
          // Just the ring (score inside) and "Skill score" under it; opens the Skill Score page.
          <Link
            href={href("/skill-score")}
            className="group flex flex-col items-center gap-2 rounded-2xl p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400/60"
            aria-label={`Skill score ${data.skillScore} out of 1000. View details`}
          >
            <ScoreRing value={data.skillScore} max={1000} size={112} stroke={9} track="#EDE4CF" />
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-700 group-hover:text-accent-600">Skill score</span>
          </Link>
        }
        chips={
          <>
            {data.streakDays > 0 && <GreetingChip icon={<Flame className="h-3.5 w-3.5 text-accent-600" />}>{t("greet.streak", { n: data.streakDays })}</GreetingChip>}
            <GreetingChip icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}>{t("greet.testsDone", { n: data.testsCompleted })}</GreetingChip>
          </>
        }
        action={
          <ButtonLink href={href("/test/start")} size="sm" variant="accent" leftIcon={<PlayCircle className="h-4 w-4" />} className="shadow-md font-bold">
            {t("greet.startNew")}
          </ButtonLink>
        }
      />

      <StudentCoursesSection />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          index={0}
          label="Overall skill score"
          value={data.skillScore}
          valueColor={scoreColor(data.skillScore)}
          icon={<Award className="h-4.5 w-4.5" />}
          delta={
            data.testsCompleted > 1
              ? { value: data.skillScoreDelta, label: "since last test" }
              : { value: 0, label: "baseline (0% growth)" }
          }
          footer={<ScoreScale value={data.skillScore} />}
        />
        <StatTile index={1} label="Tests completed" value={data.testsCompleted} icon={<CheckCircle2 className="h-4.5 w-4.5" />} footer={<p className="text-xs text-navy-500">{data.weeklyGoal.completed} this week</p>} />
        <StatTile index={2} label="Average accuracy" value={data.averageAccuracy} format={(v) => `${Math.round(v)}%`} icon={<Target className="h-4.5 w-4.5" />} footer={<ProgressBar value={data.averageAccuracy} label="Average accuracy" />} />
        <StatTile index={3} label="Current streak" value={data.streakDays} format={(v) => `${Math.round(v)} ${Math.round(v) === 1 ? "day" : "days"}`} icon={<Flame className="h-4.5 w-4.5" />} footer={<p className="text-xs text-navy-500">{data.streakDays ? "Keep it going today" : "Take a test today to start one"}</p>} />
      </div>


      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Skill score over time"
            subtitle={
              data.skillHistory.length <= 1
                ? `Test 1 completed · Baseline score: ${data.skillScore} (Growth: 0%)`
                : `Comparing ${data.skillHistory.length} tests · ${data.growthPercentage && data.growthPercentage > 0 ? `+${data.growthPercentage}%` : `${data.growthPercentage ?? 0}%`} overall growth`
            }
            action={<Link href={href("/skill-score")} className="text-sm font-semibold text-primary-700 hover:underline">Details</Link>}
          />
          <CardBody>
            {data.skillHistory.length > 0 ? (
              <LineChart
                ariaLabel="Skill score after each test"
                data={data.skillHistory.map((h, i) => ({
                  label: `Test ${h.testNumber ?? i + 1}`,
                  value: h.score,
                  detail: `${formatDate(h.date)}${h.delta !== undefined && h.delta !== 0 ? ` (${h.delta > 0 ? `+${h.delta}` : h.delta} pts)` : i === 0 ? " · Baseline" : ""}${h.accuracy !== undefined ? ` · ${h.accuracy}% acc` : ""}`,
                }))}
              />
            ) : (
              <p className="py-12 text-center text-sm text-navy-500">Take your first test to see your performance graph.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Learning progress" subtitle="Subtopics practised in your subjects" />
          <CardBody className="flex flex-col items-center">
            <ScoreRing value={data.learningProgress} size={150} label="covered" format={(v) => `${Math.round(v)}%`} />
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

      {/* Cards are as tall as their content (items-start); a list grows to about 5 rows, then scrolls. */}
      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent test results" action={<Link href={href("/dashboard/tests")} className="text-sm font-semibold text-primary-700 hover:underline">View all</Link>} />
          <CardBody className="pt-2">
            <div className="scrollbar-thin max-h-[372px] overflow-y-auto pr-1">
              <RecentResults items={data.recentResults} />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recommended for you" subtitle="Based on your latest results" />
          <CardBody>
            {data.recommended.length ? (
              <div className="scrollbar-thin max-h-[372px] overflow-y-auto pr-1">
                <Recommended items={data.recommended} />
              </div>
            ) : (
              <p className="text-sm text-navy-500">Recommendations appear after a few tests.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader title="Subject performance" subtitle="Average accuracy per subject" />
          <CardBody>
            <div className="scrollbar-thin max-h-[320px] overflow-y-auto pr-1">
              <BarList items={data.subjectPerformance.map((s) => ({ label: s.subject, value: s.accuracy, color: SUBJECT_COLOR[s.subject], tag: `${s.testsTaken} ${s.testsTaken === 1 ? "test" : "tests"}` }))} />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Topic mastery" subtitle="Weighted by question difficulty" action={<Link href={href("/skill-score")} className="text-sm font-semibold text-primary-700 hover:underline">All topics</Link>} />
          <CardBody>
            <div className="scrollbar-thin max-h-[320px] overflow-y-auto pr-1">
              <MasteryList topics={data.topicMastery} />
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
