"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, FilePlus2, ShieldCheck, ShieldX, UserRound } from "lucide-react";
import type { ReviewDashboard, ReviewDecisions } from "@/types/admin";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatStrip } from "@/components/dashboard/StatStrip";
import { StatTile } from "@/components/dashboard/StatTile";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { InfoTip } from "@/components/common/InfoTip";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { BarList } from "@/components/charts/BarList";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { DonutChart } from "@/components/charts/DonutChart";
import { SERIES, STATUS } from "@/components/charts/palette";
import { formatRelative, formatCompact } from "@/utils/format";

const num = (v: number) => Math.round(v).toLocaleString("en-IN");
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/**
 * The reviewer's dashboard: how many questions came in, how many are waiting, published and not
 * published, the last 14 days, which subjects have questions waiting, and which questions have problems.
 */
export default function ReviewDashboardPage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => adminService.reviewDashboard(), []);
  const review = (tab?: "rejected" | "published") => `${href("/review")}${tab ? `?tab=${tab}` : ""}`;

  return (
    <RequirePermission perm="review_dashboard">
      <PageHeader
        title="Review dashboard"
        description="Questions sent for review, what is waiting, what you published and what was sent back."
        action={
          data && (
            <ButtonLink href={review()} leftIcon={<ShieldCheck />}>
              {data.totals.pending ? `Review ${num(data.totals.pending)} waiting` : "Open review"}
            </ButtonLink>
          )
        }
      />

      {loading ? (
        <div className="space-y-6">
          <CardSkeleton lines={1} />
          <CardSkeleton lines={6} />
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load the review dashboard."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          <StatStrip className="grid-cols-2 xl:grid-cols-4">
            <StatTile
              index={0}
              tone="info"
              label="New questions"
              value={data.totals.sentToday}
              format={formatCompact}
              exact={num}
              icon={<FilePlus2 />}
              hint="Questions sent for review today (new ones and fixed ones sent again)."
              footer={<p className="text-[12px] text-navy-500">{num(data.totals.sentThisWeek)} in the last 7 days</p>}
            />
            <StatTile
              index={1}
              tone="warning"
              label="Waiting for review"
              value={data.totals.pending}
              format={formatCompact}
              exact={num}
              icon={<Clock />}
              href={review()}
              footer={<p className="text-[12px] text-navy-500">{data.totals.oldestWaitingAt ? `Oldest sent ${formatRelative(data.totals.oldestWaitingAt)}` : "Nothing waiting"}</p>}
            />
            <StatTile
              index={2}
              tone="success"
              label="Published"
              value={data.totals.published}
              format={formatCompact}
              exact={num}
              icon={<CheckCircle2 />}
              href={review("published")}
              hint="Questions students get in tests now."
              footer={<p className="text-[12px] text-navy-500">{num(data.decisions.today.published)} published today · {num(data.decisions.week.published)} this week</p>}
            />
            <StatTile
              index={3}
              tone="danger"
              label="Not published"
              value={data.totals.rejected}
              format={formatCompact}
              exact={num}
              icon={<ShieldX />}
              href={review("rejected")}
              hint="Sent back with a reason. They come back for review once the writer fixes them."
              footer={<p className="text-[12px] text-navy-500">{num(data.decisions.today.rejected)} sent back today · {num(data.decisions.week.rejected)} this week</p>}
            />
          </StatStrip>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <ActivityCard daily={data.daily} />
            <MyWorkCard mine={data.mine} />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
            <StatusCard totals={data.totals} />
            <WaitingCard rows={data.waitingBySubject} reviewHref={review()} />
          </div>

          <ProblemsCard rows={data.problems} allHref={review("rejected")} />
        </div>
      )}
    </RequirePermission>
  );
}

/** Questions reviewed each day (published + not published), with each day's split in a table below. */
function ActivityCard({ daily }: { daily: ReviewDashboard["daily"] }) {
  const any = daily.some((d) => d.published || d.rejected || d.sent);
  const week = daily.slice(-7);
  return (
    <Card>
      <CardHeader title="Last 14 days" subtitle="Questions reviewed each day" />
      <CardBody>
        {any ? (
          <>
            <ColumnChart data={daily.map((d) => ({ label: dayLabel(d.date), value: d.published + d.rejected, color: SERIES[0] }))} height={190} ariaLabel="Questions reviewed each day, last 14 days" />
            {/* Phones: one row per day (Sent / Published / Not published side by side). */}
            <table className="mt-4 w-full text-left text-xs sm:hidden">
              <thead className="text-navy-400">
                <tr>
                  <th className="py-1.5 font-medium">Day</th>
                  <th className="py-1.5 text-right font-medium">Sent</th>
                  <th className="py-1.5 text-right font-medium">Published</th>
                  <th className="py-1.5 text-right font-medium">Not published</th>
                </tr>
              </thead>
              <tbody className="tabular-nums text-navy-700">
                {week.map((d) => (
                  <tr key={d.date} className="border-t border-navy-100">
                    <td className="py-1.5 font-medium text-navy-600">{dayLabel(d.date)}</td>
                    {(["sent", "published", "rejected"] as const).map((key) => (
                      <td key={key} className="py-1.5 text-right">
                        {d[key] || <span className="text-navy-300">0</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-xs">
                <thead className="text-navy-400">
                  <tr>
                    <th className="py-1.5 font-medium">Last 7 days</th>
                    {week.map((d) => (
                      <th key={d.date} className="py-1.5 text-right font-medium">
                        {dayLabel(d.date)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular-nums text-navy-700">
                  {(
                    [
                      ["Sent for review", "sent"],
                      ["Published", "published"],
                      ["Not published", "rejected"],
                    ] as const
                  ).map(([label, key]) => (
                    <tr key={key} className="border-t border-navy-100">
                      <td className="py-1.5 font-medium text-navy-600">{label}</td>
                      {week.map((d) => (
                        <td key={d.date} className="py-1.5 text-right">
                          {d[key] || <span className="text-navy-300">0</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="rounded-xl bg-surface px-4 py-10 text-center text-sm text-navy-500">No questions sent or reviewed in the last 14 days.</p>
        )}
      </CardBody>
    </Card>
  );
}

function MyWorkCard({ mine }: { mine: ReviewDashboard["mine"] }) {
  const rows: [string, ReviewDecisions][] = [
    ["Today", mine.today],
    ["Last 7 days", mine.week],
    ["All time", mine.all],
  ];
  return (
    <Card>
      <CardHeader title="Your reviews" subtitle="Questions you published or sent back" />
      <CardBody className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-1 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
        {rows.map(([label, d]) => (
          <div key={label} className="min-w-0 rounded-xl border border-navy-100 p-3 sm:p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-navy-800">{label}</span>
              <span className="font-display text-lg font-bold tabular-nums text-navy-900">{num(d.published + d.rejected)}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 text-success-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> {num(d.published)} published
              </span>
              <span className="inline-flex items-center gap-1.5 text-danger-700">
                <ShieldX className="h-3.5 w-3.5" /> {num(d.rejected)} not published
              </span>
            </div>
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

function StatusCard({ totals }: { totals: ReviewDashboard["totals"] }) {
  const slices = [
    { label: "Published", value: totals.published, color: STATUS.good },
    { label: "Waiting for review", value: totals.pending, color: STATUS.warning },
    { label: "Not published", value: totals.rejected, color: STATUS.critical },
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
              <div className="flex items-center justify-center gap-0.5 font-display text-xl font-bold tabular-nums text-navy-900">
                {formatCompact(total)}
                {formatCompact(total) !== num(total) && (
                  <InfoTip label={`Questions: ${num(total)}`} align="right" className="pointer-events-auto font-sans">
                    {num(total)}
                  </InfoTip>
                )}
              </div>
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
          <p className="rounded-xl bg-surface px-4 py-10 text-center text-sm text-navy-500">Nothing is waiting for review.</p>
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
        subtitle="Sent back to the writer, with the reason — they return for review once fixed"
        action={
          rows.length > 0 && (
            <Link href={allHref} className="inline-flex items-center gap-1 text-sm font-semibold text-royal-700 hover:text-royal-900">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )
        }
      />
      <CardBody>
        {rows.length ? (
          <ul className="divide-y divide-navy-100">
            {rows.map((r) => (
              <li key={r.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <p className="min-w-0 flex-1 text-sm font-medium text-navy-900">{r.text || "(picture question)"}</p>
                  <span className="shrink-0 text-xs text-navy-400">#{r.id}</span>
                </div>
                <p className="mt-0.5 text-xs text-navy-500">{[r.course, r.subject, r.topic].filter(Boolean).join(" · ")}</p>
                {r.reason && <p className="mt-2 rounded-lg bg-danger-50 px-3 py-2 text-[13px] text-danger-700 ring-1 ring-inset ring-danger-500/15">{r.reason}</p>}
                <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-xs text-navy-400">
                  <UserRound className="h-3 w-3" /> Written by {r.author ?? "—"}
                  {r.reviewedBy && <> · sent back by {r.reviewedBy}</>}
                  {r.reviewedAt && <> · {formatRelative(r.reviewedAt)}</>}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface px-4 py-10 text-center text-sm text-navy-500">No questions with problems right now.</p>
        )}
      </CardBody>
    </Card>
  );
}
