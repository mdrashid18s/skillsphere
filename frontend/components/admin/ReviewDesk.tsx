"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, ShieldCheck, Undo2, UserRound } from "lucide-react";
import type { ReviewDashboard, ReviewDay } from "@/types/admin";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatTile } from "@/components/dashboard/StatTile";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { BarList } from "@/components/charts/BarList";
import { LabelledBars } from "@/components/charts/LabelledBars";
import { byMonth, DEFAULT_RANGE, isoDay, RangeFilter, rangeDates, rangeLabel, type DateRange } from "@/components/dashboard/RangeFilter";
import { DonutChart } from "@/components/charts/DonutChart";
import { STATUS } from "@/components/charts/palette";
import { formatRelative, formatCompact } from "@/utils/format";
import { cn } from "@/utils/cn";

const num = (v: number) => Math.round(v).toLocaleString("en-IN");
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/**
 * The reviewer's dashboard: how many questions came in, how many are waiting, published and sent
 * back, day by day for any month, which subjects have questions waiting, and which questions have problems.
 */
export function ReviewDesk({ headerAction }: { headerAction?: React.ReactNode } = {}) {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => adminService.reviewDashboard(), []);
  const review = (tab?: "rejected" | "published") => `${href("/review")}${tab ? `?tab=${tab}` : ""}`;

  return (
    <RequirePermission perm="review_dashboard">
      <PageHeader
        title="Review desk"
        description="Questions in review and their status."
        action={
          (headerAction || data) && (
            <div className="flex flex-wrap items-center gap-2">
              {headerAction}
              {data && (
                <ButtonLink size="sm" href={review()} leftIcon={<ShieldCheck />}>
                  {data.totals.pending ? `Review ${num(data.totals.pending)} waiting` : "Open review"}
                </ButtonLink>
              )}
            </div>
          )
        }
      />

      {loading ? (
        <CardSkeleton label="Loading review desk…" lines={12} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load the review desk."} onRetry={reload} />
      ) : (
        <div className="space-y-3">
          {/* Three separate cards in one row at every width. Phones: icon, number, label (no footer line). */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <StatTile
              index={0}
              tone="success"
              label="Published"
              dense
              chip
              phoneStack
              value={data.totals.published}
              format={formatCompact}
              exact={num}
              icon={<CheckCircle2 />}
              href={review("published")}
              hint="Questions students get in tests now."
              footer={<p className="text-[11px] text-navy-500 sm:text-[12px]">{`${num(data.decisions.today.published)} today`}</p>}
            />
            <StatTile
              index={1}
              tone="warning"
              label="Waiting"
              dense
              chip
              phoneStack
              value={data.totals.pending}
              format={formatCompact}
              exact={num}
              icon={<Clock />}
              hint="Questions currently waiting for a reviewer’s decision."
              href={review()}
              footer={<p className="text-[11px] text-navy-500 sm:text-[12px]">{data.totals.oldestWaitingAt ? `Oldest ${formatRelative(data.totals.oldestWaitingAt)}` : "Nothing waiting"}</p>}
            />
            <StatTile
              index={2}
              tone="danger"
              label="Sent back"
              dense
              chip
              phoneStack
              value={data.totals.rejected}
              format={formatCompact}
              exact={num}
              icon={<Undo2 />}
              href={review("rejected")}
              hint="Sent back with a reason. They come back for review once the writer fixes them."
              footer={<p className="text-[11px] text-navy-500 sm:text-[12px]">{`${num(data.decisions.today.rejected)} today`}</p>}
            />
          </div>

          <ActivityCard daily={data.daily} firstYear={data.firstYear} />
          <MyWorkCard mine={data.mine} />

          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
            <StatusCard totals={data.totals} />
            <WaitingCard rows={data.waitingBySubject} reviewHref={review()} />
          </div>

          <ProblemsCard rows={data.problems} allHref={review("rejected")} />
        </div>
      )}
    </RequirePermission>
  );
}

/**
 * Questions published each day: the total for the chosen range on top, bars (date and count on hover), and
 * one Filters button (time range or custom dates). The last 30 days come with the dashboard; an older
 * range is fetched, the bars dimmed meanwhile.
 */
function ActivityCard({ daily, firstYear }: { daily: ReviewDay[]; firstYear: number }) {
  const today = daily[daily.length - 1]?.date ?? isoDay(new Date());
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);
  const [fetched, setFetched] = useState<{ key: string; days: ReviewDay[] | null } | null>(null);

  const firstDay = `${Math.min(firstYear, Number(today.slice(0, 4)))}-01-01`;
  const [from, to] = rangeDates(range, today, firstDay);
  const monthly = byMonth(range);
  const key = `${from}_${to}_${monthly}`;
  const inHand = !monthly && !!daily.length && from >= daily[0].date;
  useEffect(() => {
    if (inHand) return;
    let live = true;
    adminService
      .reviewDaily(from, to, monthly ? "month" : "day")
      .then((r) => live && setFetched({ key, days: r.daily }))
      .catch(() => live && setFetched({ key, days: null }));
    return () => {
      live = false;
    };
  }, [from, to, monthly, key, inHand]);

  const loading = !inHand && fetched?.key !== key;
  const failed = !inHand && fetched?.key === key && fetched.days === null;
  // While another range loads, the bars on screen stay (dimmed).
  const days = inHand ? daily.filter((d) => d.date >= from && d.date <= to) : (fetched?.days ?? daily.slice(-14));
  // All time: one bar per month ("Dec 26").
  const label = (iso: string) => (monthly ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : dayLabel(iso));
  const total = days.reduce((s, d) => s + d.published, 0);
  // Hover tip: the full date ("8 Dec 2026"), or the month ("December 2026").
  const tip = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", monthly ? { month: "long", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
  const data = days.map((d) => ({ label: label(d.date), tip: tip(d.date), value: d.published }));
  const first = days[0]?.date;
  const mid = days[Math.floor((days.length - 1) / 2)]?.date;
  const last = days[days.length - 1]?.date;
  const axis: [string, string, string] = [first ? label(first) : "", days.length > 2 && mid ? label(mid) : "", !monthly && last === today ? "Today" : last ? label(last) : ""];
  const period = rangeLabel(range, today);

  return (
    <Card>
      <CardBody className="pt-3 sm:pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-[12.5px] text-navy-500">Published · {period}</p>
            <p className="mt-0.5 flex items-baseline gap-1.5">
              <span className="font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-navy-900 tabular-nums">{num(total)}</span>
              <span className="text-sm text-navy-500">{total === 1 ? "question" : "questions"}</span>
            </p>
          </div>
          <RangeFilter value={range} onChange={setRange} today={today} minDate={firstDay} />
        </div>

        <div className="mt-4">
          {failed ? (
            <p className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-danger-700">Couldn’t load {period}. Pick it again to retry.</p>
          ) : (
            <div className={cn("transition-opacity", loading && "opacity-40")} aria-busy={loading}>
              <LabelledBars data={data} color={STATUS.good} axis={axis} valueText={(v) => `${num(v)} published`} ariaLabel={`Published each ${monthly ? "month" : "day"}, ${period}`} />
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
/** The signed-in reviewer's own decisions, all time: one slim line. */
function MyWorkCard({ mine }: { mine: ReviewDashboard["mine"] }) {
  const d = mine.all;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3 py-3 sm:px-5">
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-semibold leading-5 text-navy-900">Your reviews</h3>
          <p className="text-[12.5px] leading-snug text-navy-400">All time</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
            <span className="inline-flex items-center gap-1 text-success-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {num(d.published)} published
            </span>
            <span className="inline-flex items-center gap-1 text-danger-700">
              <Undo2 className="h-3.5 w-3.5" /> {num(d.rejected)} sent back
            </span>
          </div>
          <span className="shrink-0 font-display text-lg font-bold tabular-nums text-navy-900">{num(d.published + d.rejected)}</span>
        </div>
      </div>
    </Card>
  );
}

function StatusCard({ totals }: { totals: ReviewDashboard["totals"] }) {
  const slices = [
    { label: "Published", value: totals.published, color: STATUS.good },
    { label: "Waiting for review", value: totals.inReview ?? totals.pending, color: STATUS.warning },
    { label: "Sent back", value: totals.rejected, color: STATUS.critical },
    { label: "Draft (not sent yet)", value: totals.drafts, color: "#94a3b8" },
  ];
  const total = slices.reduce((s, x) => s + x.value, 0);
  return (
    <Card>
      <CardHeader title="All questions" subtitle="Where every question in the bank stands" />
      <CardBody>
        <DonutChart
          slices={slices}
          ariaLabel="Questions by review status"
          formatValue={num}
          center={
            <div>
              {/* The exact count is in the list beside the ring. */}
              <div className="font-display text-xl font-bold tabular-nums text-navy-900">{formatCompact(total)}</div>
              <div className="text-xs text-navy-500">questions</div>
            </div>
          }
        />
      </CardBody>
    </Card>
  );
}

function WaitingCard({ rows, reviewHref }: { rows: ReviewDashboard["waitingBySubject"]; reviewHref: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card>
      <CardHeader
        title="Waiting, by subject"
        subtitle="Where the waiting questions are"
        action={
          rows.length > 0 && (
            <Link href={reviewHref} className="inline-flex items-center gap-1 text-sm font-semibold text-royal-700 hover:text-royal-900">
              Review <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )
        }
      />
      <CardBody>
        {rows.length ? (
          <BarList
            items={rows.map((r) => ({
              label: r.course ? `${r.course} · ${r.subject}` : r.subject,
              value: r.count,
              max,
              color: STATUS.warning,
              meta: r.oldest ? `Oldest sent ${formatRelative(r.oldest)}` : undefined,
            }))}
            format={num}
          />
        ) : (
          <p className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-navy-500">Nothing is waiting for review.</p>
        )}
      </CardBody>
    </Card>
  );
}

/** The latest questions sent back: what is wrong with each one. */
function ProblemsCard({ rows, allHref }: { rows: ReviewDashboard["problems"]; allHref: string }) {
  return (
    <Card>
      <CardHeader
        title="Questions with problems"
        subtitle="Sent back to the writer — they return once fixed"
        action={
          rows.length > 0 && (
            <Link href={allHref} className="inline-flex items-center gap-1 text-sm font-semibold text-royal-700 hover:text-royal-900">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )
        }
      />
      <CardBody className="pt-1">
        {rows.length ? (
          <ul className="divide-y divide-navy-100">
            {rows.map((r) => (
              <li key={r.id} className="py-2.5 first:pt-1 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <p className="min-w-0 flex-1 text-sm font-medium text-navy-900">{r.text || "(picture question)"}</p>
                </div>
                <p className="mt-0.5 text-xs text-navy-500">{[r.course, r.subject, r.topic].filter(Boolean).join(" · ")}</p>
                {r.reason && <p className="mt-1.5 rounded-lg bg-danger-50 px-2.5 py-1.5 text-xs text-danger-700 ring-1 ring-inset ring-danger-500/15">{r.reason}</p>}
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-navy-400">
                  <UserRound className="h-3 w-3" /> {r.author ?? "—"}
                  {r.reviewedBy && <> · sent back by {r.reviewedBy}</>}
                  {r.reviewedAt && <> · {formatRelative(r.reviewedAt)}</>}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-navy-500">No questions with problems right now.</p>
        )}
      </CardBody>
    </Card>
  );
}
