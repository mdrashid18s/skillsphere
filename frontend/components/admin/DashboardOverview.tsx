"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CheckCircle2, ChevronRight, ClipboardCheck, CreditCard, Globe, GraduationCap, IndianRupee, MessagesSquare, ShieldAlert, Target, UserPlus, Users } from "lucide-react";
import type { AdminOverview } from "@/types/admin";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { useSite } from "@/contexts/SiteContext";
import { formatDate, formatPercent, formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const num = (v: number) => v.toLocaleString("en-IN");
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

function ViewAll({ to, label = "View all" }: { to: string; label?: string }) {
  return (
    <Link href={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-royal-700 hover:text-royal-900">
      {label} <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

/** Today's numbers, each with yesterday's beside it. */
export function TodayCard({ data, className }: { data: AdminOverview; className?: string }) {
  const { href } = useSite();
  const { today, yesterday } = data;
  const cells: { label: string; value: string; sub: string; icon: ReactNode; tone: string; to: string }[] = [
    { label: "New students", value: num(today.newStudents), sub: `Yesterday ${num(yesterday.newStudents)}`, icon: <UserPlus />, tone: "tone-indigo", to: href("/students") },
    { label: "Tests taken", value: num(today.testsTaken), sub: `Yesterday ${num(yesterday.testsTaken)}`, icon: <ClipboardCheck />, tone: "tone-success", to: href("/tests-taken") },
    { label: "Revenue", value: rupees(today.revenue), sub: `Yesterday ${rupees(yesterday.revenue)}`, icon: <IndianRupee />, tone: "tone-gold", to: href("/revenue") },
    { label: "Active students", value: num(today.activeStudents), sub: "Took a test in the last 7 days", icon: <Users />, tone: "tone-info", to: href("/results") },
  ];
  return (
    <Card className={cn("no-hover flex h-full flex-col overflow-hidden", className)}>
      <CardHeader title="Today" subtitle={formatDate(new Date().toISOString(), { weekday: "long", day: "numeric", month: "long" })} className="border-b border-navy-100 pb-2.5 sm:pb-3" />
      <div className="grid flex-1 grid-cols-2 gap-px bg-navy-100">
        {cells.map((c) => (
          <Link key={c.label} href={c.to} className={cn("group min-w-0 bg-white p-2.5 transition hover:bg-navy-50/50 sm:p-4", c.tone)}>
            <span className="flex items-center gap-1.5 sm:gap-2">
              <span className="icon-chip grid h-6 w-6 shrink-0 place-items-center rounded-md sm:h-7 sm:w-7 sm:rounded-lg [&_svg]:h-3 [&_svg]:w-3 sm:[&_svg]:h-3.5 sm:[&_svg]:w-3.5">{c.icon}</span>
              <span className="min-w-0 flex-1 whitespace-nowrap truncate text-[10.5px] font-semibold uppercase leading-tight tracking-tight text-navy-500 sm:text-[11.5px] sm:tracking-wider" title={c.label}>
                {c.label}
              </span>
            </span>
            <span className="mt-2 block font-display text-xl font-bold leading-none tabular-nums text-navy-900 sm:mt-2.5 sm:text-2xl">{c.value}</span>
            <span className="mt-1 block truncate text-[11.5px] leading-snug text-navy-500 sm:text-xs">{c.sub}</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

/** The work waiting for the team: each row opens the page where it is done. */
export function AttentionCard({ data }: { data: AdminOverview }) {
  const { href } = useSite();
  const a = data.attention;
  const rows = [
    { label: "Student queries", body: "Tickets waiting for a reply", count: a.openQueries, icon: MessagesSquare, to: href("/messages") },
    { label: "Website inquiries", body: "New messages from Contact us", count: a.newInquiries, icon: Globe, to: `${href("/messages")}?tab=inquiries` },
    { label: "Pending payments", body: "Checkouts not confirmed yet", count: a.pendingPayments, icon: CreditCard, to: href("/revenue") },
    { label: "Flagged tests", body: "Left the test screen (last 7 days)", count: a.flaggedTests, icon: ShieldAlert, to: `${href("/test-logs")}?flagged=1&days=7` },
  ];
  const waiting = rows.reduce((s, r) => s + r.count, 0);
  return (
    <Card className="no-hover flex h-full flex-col overflow-hidden">
      <CardHeader
        title="Needs your attention"
        subtitle={waiting ? `${num(waiting)} item${waiting === 1 ? "" : "s"} waiting` : "Nothing waiting right now"}
        action={waiting ? undefined : <CheckCircle2 className="h-5 w-5 text-success-600" />}
        className="border-b border-navy-100 pb-2.5 sm:pb-3"
      />
      <div className="grid flex-1 grid-cols-2 gap-px bg-navy-100 sm:grid-cols-1 sm:gap-0 sm:bg-transparent sm:divide-y sm:divide-navy-100">
        {rows.map((r) => (
          <Link key={r.label} href={r.to} className="group flex min-w-0 items-center gap-2 bg-white p-2.5 transition hover:bg-navy-50/50 sm:gap-3 sm:px-5 sm:py-3">
            <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg ring-1 ring-inset sm:h-8 sm:w-8", r.count ? "bg-warning-50 text-warning-700 ring-warning-200" : "bg-navy-50 text-navy-400 ring-navy-100")}>
              <r.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold leading-snug text-navy-900 sm:text-sm" title={r.label}>{r.label}</span>
              <span className="hidden truncate text-xs text-navy-500 sm:block">{r.body}</span>
            </span>
            {r.count ? (
              <span className="shrink-0 rounded-full bg-warning-100 px-2 py-0.5 text-xs font-bold tabular-nums text-warning-800 sm:px-2.5 sm:text-[13px]">{num(r.count)}</span>
            ) : (
              <span className="hidden shrink-0 text-xs font-medium text-success-700 sm:inline">All clear</span>
            )}
            <ChevronRight className="hidden h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-navy-600 sm:block" />
          </Link>
        ))}
      </div>
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-surface px-4 py-8 text-center text-sm text-navy-500">{children}</p>;
}

const scoreTone = (p: number | null) =>
  p === null ? "bg-navy-50 text-navy-500 ring-navy-200" : p >= 70 ? "bg-success-50 text-success-700 ring-success-200" : p >= 40 ? "bg-warning-50 text-warning-700 ring-warning-200" : "bg-danger-50 text-danger-700 ring-danger-200";

/** The courses with the latest tests; each opens the course page with its students and their tests. */
export function CourseResultsCard({ data }: { data: AdminOverview }) {
  const { href } = useSite();
  return (
    <Card className="no-hover flex h-full flex-col">
      <CardHeader title="Latest course results" subtitle="How many students took tests in each course" action={<ViewAll to={href("/results")} />} />
      <CardBody className="flex-1 pt-3">
        {data.courseResults.length ? (
          <ul className="divide-y divide-navy-100">
            {data.courseResults.map((c) => {
              const Icon = c.category === "class" ? GraduationCap : Target;
              return (
                <li key={`${c.category}:${c.id}`}>
                  <Link href={href(`/courses/${c.category}/${c.id}`)} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-navy-50/60">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-navy-900 sm:truncate">{c.name}</span>
                      <span className="block text-xs text-navy-500 sm:truncate">
                        <b className="font-semibold text-navy-700">{num(c.students)}</b> {c.students === 1 ? "student" : "students"} · {num(c.tests)} {c.tests === 1 ? "test" : "tests"} · last {formatRelative(c.lastTestAt)}
                      </span>
                    </span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-bold tabular-nums ring-1 ring-inset", scoreTone(c.avgPercent))} title="Average marks">
                      {c.avgPercent === null ? "—" : `Avg ${formatPercent(c.avgPercent)}`}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 max-sm:hidden text-navy-300 transition group-hover:text-navy-600" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>No tests submitted yet.</Empty>
        )}
      </CardBody>
    </Card>
  );
}

const MESSAGE_STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: "Waiting", tone: "bg-warning-50 text-warning-700 ring-warning-200" },
  new: { label: "New", tone: "bg-warning-50 text-warning-700 ring-warning-200" },
  answered: { label: "Answered", tone: "bg-info-50 text-info-700 ring-info-200" },
  replied: { label: "Replied", tone: "bg-info-50 text-info-700 ring-info-200" },
  closed: { label: "Closed", tone: "bg-navy-50 text-navy-500 ring-navy-200" },
};

/** The latest student queries and website inquiries; each opens it in Messages. */
export function RecentMessagesCard({ data }: { data: AdminOverview }) {
  const { href } = useSite();
  return (
    <Card className="no-hover flex h-full flex-col">
      <CardHeader title="Latest queries & inquiries" subtitle="Student tickets and Contact us messages" action={<ViewAll to={href("/messages")} />} />
      <CardBody className="flex-1 pt-3">
        {data.recentMessages.length ? (
          <ul className="divide-y divide-navy-100">
            {data.recentMessages.map((m) => {
              const isQuery = m.kind === "query";
              const st = MESSAGE_STATUS[m.status] ?? MESSAGE_STATUS.closed;
              const to = isQuery ? `${href("/messages")}?ticket=${m.id}` : `${href("/messages")}?tab=inquiries&inquiry=${m.id}`;
              return (
                <li key={`${m.kind}:${m.id}`}>
                  <Link href={to} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-navy-50/60">
                    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset", isQuery ? "bg-royal-50 text-royal-700 ring-royal-100" : "bg-info-50 text-info-700 ring-info-100")}>
                      {isQuery ? <MessagesSquare className="h-[18px] w-[18px]" /> : <Globe className="h-[18px] w-[18px]" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-navy-900" title={m.title}>
                        {m.title}
                      </span>
                      <span className="block truncate text-xs text-navy-500">
                        <span className="capitalize">{m.name}</span> · {isQuery ? "Query" : "Inquiry"} · {formatRelative(m.at)}
                      </span>
                    </span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 ring-inset", st.tone)}>{st.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>No queries or inquiries yet.</Empty>
        )}
      </CardBody>
    </Card>
  );
}

