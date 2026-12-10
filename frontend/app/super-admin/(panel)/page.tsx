"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, ArrowUpRight, ClipboardCheck, Crown, FileQuestion, Upload, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission, firstAdminPath } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { StatTile } from "@/components/dashboard/StatTile";
import { BarList } from "@/components/charts/BarList";
import { CoursesCard } from "@/components/admin/CoursesCard";
import { AttentionCard, CourseResultsCard, RecentMessagesCard, TodayCard } from "@/components/admin/DashboardOverview";
import { RevenueAnalyticsPanel } from "@/components/admin/RevenueAnalyticsPanel";
import { QuestionBankRingCard } from "@/components/admin/QuestionBankStats";
import { SERIES } from "@/components/charts/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";
import { formatCompact } from "@/utils/format";

const num = (v: number) => Math.round(v).toLocaleString("en-IN");

function QuickActions() {
  const { href } = useSite();
  const { user } = useAuth();
  const actions = [
    { to: href("/students"), label: "Manage students", body: "Search, verify and review", icon: Users, perm: "students" as const },
    { to: href("/results"), label: "Test results", body: "Every submitted test", icon: ClipboardCheck, perm: "results" as const },
    { to: href("/subscriptions"), label: "Subscribers", body: "Approve plan requests", icon: Crown, perm: "subscriptions" as const },
    { to: href("/questions"), label: "Question bank", body: "Add or edit questions", icon: FileQuestion, perm: "questions" as const },
    { to: href("/import"), label: "Bulk import", body: "Upload a CSV of questions", icon: Upload, perm: "import.add" as const },
  ].filter((a) => can(user, a.perm));
  return (
    <Card className="h-full">
      <CardHeader title="Quick actions" subtitle="Jump to everyday tasks" />
      {/* Phones: two compact tiles per row (an odd last one takes the row); tablets up: a list with descriptions. */}
      <CardBody className="grid grid-cols-2 gap-2.5 sm:grid-cols-1 max-sm:[&>a:last-child:nth-child(odd)]:col-span-2">
        {actions.map((a) => (
          <Link key={a.to} href={a.to} className="group flex min-w-0 flex-col items-start gap-2 rounded-xl border border-navy-100 p-3 transition hover:border-accent-300 hover:bg-accent-50/40 sm:flex-row sm:gap-3 sm:p-3.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg icon-chip">
              <a.icon className="h-[18px] w-[18px]" />
            </span>
            <span className="w-full min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 text-sm font-semibold leading-snug text-navy-900">
                {a.label} <ArrowUpRight className="hidden h-3.5 w-3.5 shrink-0 text-navy-300 transition group-hover:text-navy-700 sm:block" />
              </span>
              <span className="mt-0.5 hidden text-xs text-navy-500 sm:block">{a.body}</span>
            </span>
          </Link>
        ))}
      </CardBody>
    </Card>
  );
}

export default function AdminAnalyticsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const seesDashboard = can(user, "dashboard");
  // Without the Dashboard (e.g. a reviewer), the panel opens on the first section the member may use.
  useEffect(() => {
    const first = user && !seesDashboard ? firstAdminPath(user) : null;
    if (first) router.replace(first);
  }, [user, seesDashboard, router]);
  const { data, loading, error, reload } = useAsync(() => adminService.analytics(), [], seesDashboard);
  const { href } = useSite();
  const seesResults = can(user, "results");
  const canManageQuestions = can(user, "questions");
  // The live overview (today, waiting work, latest students and results) is for the super admin only.
  const seesOverview = !DEMO_MODE && can(user, "students");
  const overview = useAsync(() => (seesOverview ? adminService.overview() : Promise.resolve(null)), [seesOverview]);

  return (
    <RequirePermission perm="dashboard">
      <PageHeader
        title="Dashboard"
        description="Questions, students, subscribers and all-time tests across the platform."
      />
      {/* Both loads run together; the page appears once both are in, so the Today / Attention cards
          don't push the rest down a moment later. */}
      {loading || (seesOverview && overview.loading) ? (
        <CardSkeleton lines={1} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load analytics."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile index={0} tone="violet" label="Total questions" value={data.totals.questions} format={formatCompact} exact={num} icon={<FileQuestion />} href={canManageQuestions ? href("/questions") : undefined} />
            <StatTile index={1} tone="indigo" label="Registered students" value={data.totals.students} format={formatCompact} exact={num} icon={<Users />} href={can(user, "students") ? href("/students") : undefined} />
            <StatTile index={2} tone="gold" label="Active subscribers" value={data.totals.activeSubscribers ?? 0} format={formatCompact} exact={num} icon={<Crown />} href={can(user, "subscriptions") ? `${href("/subscriptions")}?status=active` : undefined} />
            <StatTile index={3} tone="success" label="Tests taken" value={data.totals.attempts} format={formatCompact} exact={num} icon={<Activity />} href={seesResults ? href("/results") : undefined} />
          </div>

          {/* Today and the waiting work, side by side (super admin only). */}
          {overview.data && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
              <TodayCard data={overview.data} />
              <AttentionCard data={overview.data} />
            </div>
          )}

          {/* Full width: the revenue graph. */}
          {can(user, "revenue") && (
            <RevenueAnalyticsPanel
              rightLink={
                <Link href={href("/revenue")} className="inline-flex items-center gap-1 text-sm font-semibold text-royal-700 hover:text-royal-900">
                  Full revenue <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          )}

          {/* The latest queries / inquiries and the courses with the latest tests. */}
          {overview.data && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
              <RecentMessagesCard data={overview.data} />
              <CourseResultsCard data={overview.data} />
            </div>
          )}

          {can(user, "courses") && <CoursesCard />}

          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", seesResults ? "lg:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2")}>
            {seesResults && <QuickActions />}
            <Card>
              <CardHeader title="Accuracy by subject" subtitle="Correct answers out of all answered" />
              <CardBody>
                {data.subjectAccuracy.length ? (
                  <BarList items={data.subjectAccuracy.map((s, i) => ({ label: s.subject, value: s.accuracy, color: SERIES[i % SERIES.length] }))} />
                ) : (
                  <p className="rounded-xl bg-surface px-4 py-8 text-center text-sm text-navy-500">No tests in the last 30 days.</p>
                )}
              </CardBody>
            </Card>
            <QuestionBankRingCard
              data={data}
              action={
                canManageQuestions ? (
                  <Link href={href("/questions")} className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-900">
                    Manage <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : undefined
              }
            />
          </div>
          {DEMO_MODE && <p className="text-xs text-navy-400">Demo mode shows sample aggregates.</p>}
        </div>
      )}
    </RequirePermission>
  );
}
