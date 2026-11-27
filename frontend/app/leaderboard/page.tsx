"use client";

import { useState } from "react";
import { Medal, Trophy, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { practiceService, type LeaderboardOwner, type LeaderboardRow } from "@/services/extras.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

const PERIODS = [
  { k: "7", label: "This week" },
  { k: "30", label: "This month" },
  { k: "all", label: "All time" },
] as const;

const MEDAL = ["text-accent-500", "text-navy-300", "text-[#c08457]"];

function Row({ r }: { r: LeaderboardRow }) {
  return (
    <li className={cn("grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_6rem_6rem_6rem] sm:px-5", r.isMe && "bg-accent-50")}>
      <span className="flex items-center gap-1 font-display text-base font-bold tabular-nums text-navy-900">
        {r.rank <= 3 ? <Medal className={cn("h-5 w-5", MEDAL[r.rank - 1])} /> : null}
        {r.rank}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-navy-900">
          {r.name}
          {r.isMe && <span className="ml-2 rounded-full bg-navy-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">You</span>}
        </span>
        {r.city && <span className="block truncate text-xs text-navy-500">{r.city}</span>}
      </span>
      <span className="text-right font-display text-base font-bold tabular-nums text-navy-900 sm:order-none">{r.avgScore}%</span>
      <span className="hidden text-right text-sm tabular-nums text-navy-600 sm:block">{r.bestScore}%</span>
      <span className="hidden text-right text-sm tabular-nums text-navy-600 sm:block">{r.tests}</span>
    </li>
  );
}

/** Rank among students of the same class / exam, by average score. Other students' surnames are shortened. */
export default function LeaderboardPage() {
  const [owner, setOwner] = useState<LeaderboardOwner | null>(null);
  const [period, setPeriod] = useState<"7" | "30" | "all">("30");
  const { data, loading, error, reload } = useAsync(
    () => practiceService.leaderboard({ category: owner?.category, ownerId: owner?.id, period }),
    [owner?.category, owner?.id, period],
  );
  const selected = data?.selected;

  return (
    <>
      <PageHeader eyebrow="Progress" title="Leaderboard" description="See where you stand among students preparing for the same class or exam. Ranked by average score." />

      {loading && !data ? (
        <CardSkeleton lines={8} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load the leaderboard."} onRetry={reload} />
      ) : !data.owners.length ? (
        <EmptyState icon={<Trophy className="h-5 w-5" />} title="Take a test to join the leaderboard" description="After your first test you'll see your rank among students of the same class or exam." action={<ButtonLink href="/test/start" variant="accent">Start a test</ButtonLink>} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {data.owners.map((o) => {
                const on = selected?.category === o.category && selected.id === o.id;
                return (
                  <button
                    key={`${o.category}-${o.id}`}
                    onClick={() => setOwner(o)}
                    className={cn("rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-inset", on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400")}
                  >
                    {o.name}
                  </button>
                );
              })}
            </div>
            <div className="inline-flex rounded-xl border border-navy-100 bg-white p-1">
              {PERIODS.map((p) => (
                <button key={p.k} onClick={() => setPeriod(p.k)} className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold", period === p.k ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {data.me ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-navy-900 p-5 text-white shadow-card">
                <p className="text-xs font-semibold uppercase tracking-wider text-accent-300">Your rank</p>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums">
                  #{data.me.rank} <span className="text-base font-medium text-navy-300">of {data.totalStudents}</span>
                </p>
              </div>
              <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">Average score</p>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums text-navy-900">{data.me.avgScore}%</p>
              </div>
              <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">Tests in this period</p>
                <p className="mt-1 font-display text-3xl font-bold tabular-nums text-navy-900">{data.me.tests}</p>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-navy-100 bg-white p-4 text-sm text-navy-600 shadow-card">You have no {selected?.name} test in this period. Take one to get a rank.</p>
          )}

          <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <div className="grid grid-cols-[3rem_minmax(0,1fr)_auto] gap-3 border-b border-navy-100 bg-surface px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-navy-500 sm:grid-cols-[3.5rem_minmax(0,1fr)_6rem_6rem_6rem] sm:px-5">
              <span>Rank</span>
              <span>Student</span>
              <span className="text-right">Average</span>
              <span className="hidden text-right sm:block">Best</span>
              <span className="hidden text-right sm:block">Tests</span>
            </div>
            {loading ? (
              <CardSkeleton lines={6} className="border-0 shadow-none" />
            ) : data.rows.length ? (
              <ol className="divide-y divide-navy-100">
                {data.rows.map((r) => (
                  <Row key={`${r.rank}-${r.name}`} r={r} />
                ))}
                {data.me && data.me.rank > data.rows.length && (
                  <>
                    <li className="px-5 py-1 text-center text-navy-300">⋯</li>
                    <Row r={data.me} />
                  </>
                )}
              </ol>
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
