"use client";

import { useState } from "react";
import { Trophy, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { practiceService, type LeaderboardRow } from "@/services/extras.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { RankArt } from "@/components/performance/PerformanceSummary";
import { cn } from "@/utils/cn";

const PERIODS = [
  { k: "7", label: "This week" },
  { k: "30", label: "This month" },
  { k: "all", label: "All time" },
] as const;

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

function Avatar({ name, me, className }: { name: string; me?: boolean; className?: string }) {
  return <span className={cn("grid shrink-0 place-items-center rounded-full font-display font-bold", me ? "bg-accent-400 text-white" : "bg-navy-100 text-navy-700", className)}>{initials(name)}</span>;
}

function Row({ r }: { r: LeaderboardRow }) {
  return (
    <li className={cn("relative grid grid-cols-[3rem_minmax(0,1fr)_4.5rem] items-center gap-3 px-4 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_10rem_5rem_4rem] sm:px-5", r.isMe && "bg-accent-50")}>
      {r.isMe && <span className="absolute inset-y-0 left-0 w-1 bg-accent-400" aria-hidden />}
      <span className="flex items-center">
        {r.rank <= 3 ? <RankArt position={r.rank} className="h-8 w-8" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-50 text-sm font-bold tabular-nums text-navy-700">{r.rank}</span>}
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <Avatar name={r.name} me={r.isMe} className="h-9 w-9 text-xs" />
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-navy-900">{r.name}</span>
            {r.isMe && <span className="shrink-0 rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">You</span>}
          </span>
          {r.city && <span className="block truncate text-xs text-navy-500">{r.city}</span>}
        </span>
      </span>
      <span className="flex items-center justify-end gap-3">
        <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-navy-100 sm:block">
          <span className="block h-full rounded-full bg-royal-600" style={{ width: `${Math.min(100, r.avgScore)}%` }} />
        </span>
        <span className="font-display text-base font-bold tabular-nums text-navy-900">{r.avgScore}%</span>
      </span>
      <span className="hidden text-right text-sm tabular-nums text-navy-600 sm:block">{r.bestScore}%</span>
      <span className="hidden text-right text-sm tabular-nums text-navy-600 sm:block">{r.tests}</span>
    </li>
  );
}

/** Rank among students of the course chosen in My Profile, by overall percentage. */
export default function LeaderboardPage() {
  const [period, setPeriod] = useState<"7" | "30" | "all">("all");
  const { data, loading, error, reload } = useAsync(() => practiceService.leaderboard({ period }), [period]);
  const selected = data?.selected;
  const me = data?.me;
  const pager = usePagination(data?.rows ?? [], 15);
  const meOnPage = pager.items.some((r) => r.isMe);

  return (
    <>
      <PageHeader
        title="Leaderboard"
        description={selected?.name ? `${selected.name} · your rank among students of your course, by overall percentage.` : "Your rank among students of your course, by overall percentage."}
        action={
          <div className="inline-flex rounded-xl bg-navy-100/70 p-1">
            {PERIODS.map((p) => (
              <button
                key={p.k}
                onClick={() => { setPeriod(p.k); pager.setPage(1); }}
                className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold transition", period === p.k ? "bg-accent-400 text-white" : "text-navy-600 hover:bg-white/70 hover:text-navy-900")}
              >
                {p.label}
              </button>
            ))}
          </div>
        }
      />

      {loading && !data ? (
        <CardSkeleton lines={8} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load the leaderboard."} onRetry={reload} />
      ) : !selected ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Take a test to join the leaderboard"
          description="After your first test you'll see your rank among students of your course."
          action={
            <ButtonLink href="/test/start" variant="accent">
              Start a test
            </ButtonLink>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Your place: the trophy / medal of your rank, your rank and your numbers. */}
          {me ? (
            <div className="no-hover flex flex-col gap-5 rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:flex-row sm:items-center sm:p-6">
              <div className="flex items-center gap-5">
                <RankArt position={me.rank} className="h-24 w-24" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">Your rank</p>
                  <p className="font-display text-[44px] font-extrabold leading-none tabular-nums text-navy-900">#{me.rank}</p>
                  <p className="mt-1 text-sm text-navy-500">{`of ${data.totalStudents} ${data.totalStudents === 1 ? "student" : "students"}`}</p>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-3 divide-x divide-navy-100 rounded-xl bg-surface py-3 sm:ml-auto sm:max-w-md">
                {[
                  { l: "Overall %", v: `${me.avgScore}%` },
                  { l: "Best", v: `${me.bestScore}%` },
                  { l: "Tests", v: String(me.tests) },
                ].map((x) => (
                  <div key={x.l} className="px-4 text-center">
                    <p className="font-display text-xl font-bold tabular-nums text-navy-900">{x.v}</p>
                    <p className="text-xs text-navy-500">{x.l}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-navy-100 bg-white p-4 text-sm text-navy-600 shadow-card">{`You have no ${selected.name} test in this period. Take one to get a rank.`}</p>
          )}

          {/* Everyone */}
          <div className="no-hover overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <div className="grid grid-cols-[3rem_minmax(0,1fr)_4.5rem] gap-3 border-b border-navy-100 bg-surface px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-navy-500 sm:grid-cols-[3.5rem_minmax(0,1fr)_10rem_5rem_4rem] sm:px-5">
              <span>Rank</span>
              <span>Student</span>
              <span className="text-right">Overall %</span>
              <span className="hidden text-right sm:block">Best</span>
              <span className="hidden text-right sm:block">Tests</span>
            </div>
            {loading ? (
              <CardSkeleton lines={6} className="border-0 shadow-none" />
            ) : data.rows.length ? (
              <>
                <ol className="divide-y divide-navy-100">
                  {pager.items.map((r) => (
                    <Row key={`${r.rank}-${r.name}`} r={r} />
                  ))}
                  {me && !meOnPage && (
                    <>
                      <li className="px-5 py-1 text-center text-navy-300">⋯</li>
                      <Row r={me} />
                    </>
                  )}
                </ol>
                <PaginationBar
                  page={pager.page}
                  pageSize={pager.pageSize}
                  total={pager.total}
                  onPageChange={pager.setPage}
                  onPageSizeChange={pager.setPageSize}
                  pageSizeOptions={[15, 25, 50]}
                />
              </>
            ) : (
              <p className="flex items-center justify-center gap-2 p-8 text-sm text-navy-500">
                <Users className="h-4 w-4" /> No tests in this period yet.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
