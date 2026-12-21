"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Lock, PlayCircle, Target, Trophy, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { practiceService, type OverallRankMe, type OverallRankRow, type OverallRanking as Ranking, type RankBadge } from "@/services/extras.service";
import { managedTestService, type TestWiseLeaderboard } from "@/services/managedTest.service";
import { formatDuration } from "@/utils/format";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { RankArt } from "@/components/performance/PerformanceSummary";
import { subjectVisual } from "@/components/common/SubjectVisual";
import { BadgeImage } from "@/components/badges/Badges";
import { StudentIdBadge } from "@/components/common/Badge";
import { cn } from "@/utils/cn";
import { SelectMenu } from "@/components/common/SelectMenu";

/*
 * The student's rank in their badge group (Bronze 1 with Bronze 1, Silver 2 with Silver 2 …) of their
 * course. Order: badge points, then overall practice %, marks, accuracy and the average % of all tests.
 * The practice level is set from the marks on its own and is not shown. Students who haven't finished
 * the practice test of every subject see "Rank Not Available" and what is left.
 */

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** The student's photo, or their initials. */
export function PersonAvatar({ name, src, me, className }: { name: string; src?: string | null; me?: boolean; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- avatar from the student's profile
    return <img src={src} alt="" className={cn("shrink-0 rounded-full object-cover", me && "ring-2 ring-accent-400", className)} />;
  }
  return <span className={cn("grid shrink-0 place-items-center rounded-full font-display font-bold", me ? "bg-accent-400 text-white" : "bg-navy-100 text-navy-700", className)}>{initials(name)}</span>;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The student's badge (e.g. "Bronze 1") as a small picture and label; "—" when the course earns no badges. */
export function BadgeTag({ badge }: { badge: RankBadge | null }) {
  if (!badge) return <span className="text-navy-300">—</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: badge.color ?? undefined }}>
      <BadgeImage badge={badge} className="h-5 w-5" />
      {badge.label}
    </span>
  );
}

/** One line at the top of the "Your rank" card: the group the student is ranked in (their badge, or the whole course). */
function GroupLine({ group, course, total }: { group: RankBadge | null; course: string; total: number }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-b border-navy-100 pb-2 text-[12.5px] sm:text-sm">
      {group ? <BadgeImage badge={group} className="h-6 w-6 shrink-0" /> : <Users className="h-4 w-4 shrink-0 text-navy-500" />}
      <span className="font-display font-bold" style={{ color: group?.color ?? undefined }}>
        {group ? `${group.label} league` : `${course} · all students`}
      </span>
      <span className="text-navy-500">
        {`· ${course} · ${total} ranked`}
      </span>
    </div>
  );
}

const GRID = "grid grid-cols-[2.5rem_minmax(0,1fr)_4.5rem] items-center gap-2.5 px-3.5 sm:grid-cols-[3.5rem_minmax(0,1fr)_6rem_6.5rem_5.5rem_5rem] sm:gap-3 sm:px-5";

function Row({ r }: { r: OverallRankRow }) {
  return (
    <li className={cn("relative py-2 sm:py-2.5", GRID, r.isMe && "bg-accent-50", r.rank <= 3 && !r.isMe && "bg-amber-50/40")}>
      {r.isMe && <span className="absolute inset-y-0 left-0 w-1 bg-accent-400" aria-hidden />}
      <span className="flex items-center">
        {r.rank <= 3 ? <RankArt position={r.rank} className="h-7 w-7 sm:h-8 sm:w-8" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-navy-50 text-xs font-bold tabular-nums text-navy-700 sm:h-8 sm:w-8 sm:text-sm">{r.rank}</span>}
      </span>
      <span className="flex min-w-0 items-center gap-2.5">
        <PersonAvatar name={r.name} src={r.avatarUrl} me={r.isMe} className="h-8 w-8 text-xs sm:h-9 sm:w-9" />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-navy-900">{r.name}</span>
            <StudentIdBadge id={r.userCode} />
            {r.isMe && <span className="shrink-0 rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">You</span>}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-navy-500">
            <span className="sm:hidden">
              <BadgeTag badge={r.badge} />
            </span>
            {r.city && <span className="truncate">{r.city}</span>}
          </span>
        </span>
      </span>
      <span className="text-right font-display text-base font-bold tabular-nums text-navy-900">{r.points.toLocaleString("en-IN")}</span>
      <span className="hidden justify-end sm:flex">
        <BadgeTag badge={r.badge} />
      </span>
      <span className="hidden text-right text-sm tabular-nums text-navy-700 sm:block">{`${fmt(r.percentage)}%`}</span>
      <span className="hidden text-right text-sm tabular-nums text-navy-600 sm:block">{`${fmt(r.accuracy)}%`}</span>
    </li>
  );
}

/** Your place: your rank and numbers, or "Rank Not Available" with each subject's progress. */
function MyStanding({ me, total, group, course }: { me: OverallRankMe; total: number; group: RankBadge | null; course: string }) {
  const groupLine = <GroupLine group={group} course={course} total={total} />;
  const working = !!me.progressLevel;
  const pct = me.requiredSubjects ? Math.round((me.completedSubjects / me.requiredSubjects) * 100) : 0;

  const progress =
    working && me.requiredSubjects > 0 ? (
      <>
        <div className="mt-3 flex items-center justify-between text-[12.5px]">
          <span className="font-semibold text-navy-800">{`${me.completedSubjects} of ${me.requiredSubjects} subjects done`}</span>
          <span className="tabular-nums text-navy-500">{pct}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-navy-100">
          <div className="h-full rounded-full bg-gradient-to-r from-royal-600 to-accent-400 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <ul className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {me.progress.map((p, i) => {
            const v = subjectVisual(p, i);
            return (
              <li key={p.subjectId} className={cn("flex min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2", p.completed ? "border-emerald-200 bg-emerald-50/50" : "border-navy-100 bg-white", !p.open && "opacity-70")}>
                <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg", v.chip)}>{v.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold leading-snug text-navy-900 sm:text-[13px]">{p.name}</span>
                  <span className="block text-[11px] text-navy-500">{p.completed ? `Best ${fmt(p.best ?? 0)}%` : p.open ? "Not taken yet" : "Locked"}</span>
                </span>
                {p.completed ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : p.open ? <Target className="h-4 w-4 shrink-0 text-navy-300" /> : <Lock className="h-3.5 w-3.5 shrink-0 text-navy-400" />}
              </li>
            );
          })}
        </ul>
      </>
    ) : null;

  if (me.ranked && me.rank) {
    return (
      <div className="no-hover rounded-xl border border-navy-100 bg-white p-3.5 shadow-card sm:rounded-2xl sm:p-4">
        {groupLine}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <RankArt position={me.rank} className="h-12 w-12 sm:h-14 sm:w-14" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Your rank</p>
              <p className="font-display text-3xl font-extrabold leading-none tabular-nums text-navy-900">#{me.rank}</p>
              <p className="mt-0.5 text-xs text-navy-500">{`of ${total} ${total === 1 ? "student" : "students"}`}</p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-y-2 divide-navy-100 rounded-xl bg-surface py-2 sm:ml-auto sm:max-w-lg sm:grid-cols-4 sm:divide-x">
            {[
              { l: "Points", v: me.points.toLocaleString("en-IN") },
              { l: "Badge", v: me.badge?.label ?? "—" },
              { l: "Overall %", v: `${fmt(me.percentage ?? 0)}%` },
              { l: "Accuracy", v: `${fmt(me.accuracy ?? 0)}%` },
            ].map((x) => (
              <div key={x.l} className="px-3 text-center">
                <p className="font-display text-lg font-bold tabular-nums text-navy-900">{x.v}</p>
                <p className="text-[11px] text-navy-500">{x.l}</p>
              </div>
            ))}
          </div>
        </div>
        {/* Ranked: just the rank and the leaderboard (the next level is picked from marks on its own). */}
      </div>
    );
  }

  const message = me.reason === "no_subjects" ? "Your course has no practice tests yet." : "Finish the Easy practice test of every subject to get your rank.";
  return (
    <div className="no-hover rounded-xl border border-navy-100 bg-white p-3.5 shadow-card sm:rounded-2xl sm:p-4">
      {groupLine}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-500 sm:h-12 sm:w-12">
            <Lock className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-navy-400">Your rank</p>
            <p className="font-display text-lg font-extrabold leading-tight text-navy-900 sm:text-xl">Rank Not Available</p>
            <p className="mt-0.5 text-[12px] leading-snug text-navy-500">{message}</p>
          </div>
        </div>
        <ButtonLink href="/test/start?mode=practice" size="sm" variant="accent" className="w-full sm:w-auto sm:shrink-0" leftIcon={<PlayCircle className="h-4 w-4" />}>
          Take a practice test
        </ButtonLink>
      </div>
      {progress}
    </div>
  );
}

/** The student's place for the dashboard and Performance: the same rank as the leaderboard. */
export interface OverallStanding {
  /** null until the Easy practice test of every subject is done. */
  position: number | null;
  of: number;
  completed: number;
  required: number;
  group: RankBadge | null;
}

export function useOverallStanding(): OverallStanding | null {
  const { data } = useAsync<Ranking>(() => practiceService.overallRank(), []);
  if (!data?.selected || !data.me) return null;
  const me = data.me;
  return { position: me.ranked && me.rank ? me.rank : null, of: data.totalRanked, completed: me.completedSubjects, required: me.requiredSubjects, group: data.group };
}

function TestWiseBoard() {
  const catalog = useAsync(() => managedTestService.catalog(), []);
  const tests = [...(catalog.data?.freeTests ?? []), ...(catalog.data?.paidTests ?? [])];
  const [testId, setTestId] = useState("");
  const effectiveId = testId || tests[0]?.id || "";
  const [board, setBoard] = useState<TestWiseLeaderboard | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!effectiveId) return;
    let active = true;
    setLoading(true);
    managedTestService
      .leaderboardForStudent(effectiveId)
      .then((res) => active && setBoard(res))
      .catch(() => active && setBoard(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [effectiveId]);

  if (catalog.loading && !catalog.data) return <CardSkeleton lines={6} />;
  if (tests.length === 0) {
    return <EmptyState icon={<Trophy className="h-5 w-5" />} title="No published tests yet" description="No tests yet" />;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-navy-100 bg-white p-3 shadow-card sm:rounded-2xl sm:p-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Compare on Same Test</p>
          <p className="text-xs font-medium text-navy-700 sm:text-sm">Rankings for the selected published test.</p>
        </div>
        <SelectMenu
          size="xs"
          align="right"
          value={String(effectiveId ?? "")}
          onChange={(v) => setTestId(v)}
          ariaLabel="Select published test"
          className="w-full sm:w-[300px]"
          options={tests.map((t) => ({ value: String(t.id), label: t.title, hint: t.level.charAt(0).toUpperCase() + t.level.slice(1) }))}
        />
      </div>

      {loading && !board ? (
        <CardSkeleton lines={6} />
      ) : !board || board.rows.length === 0 ? (
        <EmptyState icon={<Users className="h-5 w-5" />} title="No submissions yet for this test" description="Be the first!" />
      ) : (
        <div className="no-hover overflow-hidden rounded-xl border border-navy-100 bg-white shadow-card sm:rounded-2xl">
          {board.me && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 bg-royal-50/70 px-3.5 py-2 text-xs sm:px-5 sm:py-2.5 sm:text-sm">
              <span className="font-semibold text-navy-900">
                Your Rank: <b className="text-royal-700">#{board.me.rank}</b> of {board.participants}
              </span>
              <span className="font-semibold tabular-nums text-navy-700">
                {board.me.score}/{board.me.maxScore} ({board.me.percentage}%) · {board.me.accuracy}% accuracy
              </span>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] sm:min-w-[640px] sm:text-sm">
              <thead>
                <tr className="border-b border-navy-100 bg-surface text-left text-[11px] font-semibold uppercase tracking-wider text-navy-500">
                  <th className="px-3 py-2 sm:px-4">Rank</th>
                  <th className="px-2 py-2 sm:px-4">Student</th>
                  <th className="px-2 py-2 text-right sm:px-4">Score</th>
                  <th className="px-3 py-2 text-right sm:px-4">%</th>
                  <th className="hidden px-4 py-2 text-right sm:table-cell">Accuracy</th>
                  <th className="hidden px-4 py-2 text-right sm:table-cell">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {board.rows.map((r) => (
                  <tr key={`${r.rank}-${r.attemptId}`} className={cn(r.isMe && "bg-accent-50 font-semibold")}>
                    <td className="px-3 py-2 font-display font-bold text-navy-900 sm:px-4 sm:py-2.5">
                      {r.rank <= 3 ? <RankArt position={r.rank} className="h-7 w-7" /> : `#${r.rank}`}
                    </td>
                    <td className="break-words px-2 py-2 sm:px-4 sm:py-2.5">
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className="text-navy-900">{r.name}</span>
                        <StudentIdBadge id={r.userCode} />
                        {r.isMe && <span className="rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-bold uppercase text-white">You</span>}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums text-navy-800 sm:px-4 sm:py-2.5">
                      {r.score}/{r.maxScore}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-royal-700 sm:px-4 sm:py-2.5">{r.percentage}%</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums text-navy-600 sm:table-cell sm:py-2.5">{r.accuracy}%</td>
                    <td className="hidden px-4 py-2 text-right tabular-nums text-navy-500 sm:table-cell sm:py-2.5">{formatDuration(r.timeTakenSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export type LeaderboardTab = "overall" | "test";

/** The student's rank in their badge group, for their course (the one in My Profile unless given). */
export function OverallRanking({
  category,
  ownerId,
  boardTab: controlledTab,
}: {
  category?: string;
  ownerId?: string;
  boardTab?: LeaderboardTab;
}) {
  const [innerTab, setInnerTab] = useState<LeaderboardTab>("overall");
  const boardTab = controlledTab ?? innerTab;
  const { data, loading, error, reload } = useAsync<Ranking>(
    () => practiceService.overallRank({ category, ownerId }),
    [category, ownerId],
  );
  const pager = usePagination(data?.rows ?? [], 15);
  const meRow = data?.rows.find((r) => r.isMe);
  const meOnPage = pager.items.some((r) => r.isMe);

  const tabsBar =
    controlledTab === undefined ? (
      <div className="inline-flex gap-1 rounded-xl border border-navy-100 bg-white p-1 shadow-card">
        {(
          [
            ["overall", "Badge"],
            ["test", "Same test"],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setInnerTab(k)}
            className={cn(
              "h-8 rounded-lg px-3 text-xs font-semibold transition sm:text-sm",
              boardTab === k ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-surface hover:text-navy-900",
            )}
          >
            {lbl}
          </button>
        ))}
      </div>
    ) : null;

  if (boardTab === "test") {
    return (
      <div className="space-y-3">
        {tabsBar}
        <TestWiseBoard />
      </div>
    );
  }

  if (loading && !data) return <div className="space-y-3">{tabsBar}<CardSkeleton lines={8} /></div>;
  if (error || !data) return <div className="space-y-3">{tabsBar}<ErrorState message={error?.message ?? "Couldn't load the ranking."} onRetry={reload} /></div>;
  if (!data.selected) return <div className="space-y-3">{tabsBar}<EmptyState icon={<Users className="h-5 w-5" />} title="Choose your course in My Profile" description="For your course" /></div>;

  return (
    <div className="space-y-3">
      {tabsBar}
      {/* Your group (badge league) sits as one line inside the "Your rank" card. */}
      {data.me && <MyStanding me={data.me} total={data.totalRanked} group={data.group} course={data.selected.name ?? ""} />}

      {data.rows.length === 0 ? (
        <p className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-navy-200 bg-white p-6 text-sm text-navy-500">
          <Users className="h-4 w-4" /> {data.group ? `No ${data.group.label} student is ranked yet. Be the first!` : "No one is ranked yet. Be the first!"}
        </p>
      ) : (
        <>
          {/* The student's own card pops up for 2 seconds when they earn points (PointsPopup), not here. */}
          <div className="no-hover overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <div className={cn("border-b border-navy-100 bg-surface py-2.5 text-[11px] font-semibold uppercase tracking-wider text-navy-500", GRID)}>
              <span>Rank</span>
              <span>Student</span>
              <span className="text-right">Points</span>
              <span className="hidden text-right sm:block">Badge</span>
              <span className="hidden text-right sm:block">Overall %</span>
              <span className="hidden text-right sm:block">Accuracy</span>
            </div>
            <ol className={cn("divide-y divide-navy-100", loading && "opacity-60")}>
              {pager.items.map((r) => (
                <Row key={`${r.rank}-${r.name}`} r={r} />
              ))}
              {meRow && !meOnPage && (
                <>
                  <li className="px-5 py-1 text-center text-navy-300">⋯</li>
                  <Row r={meRow} />
                </>
              )}
            </ol>
            <PaginationBar page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} onPageSizeChange={pager.setPageSize} pageSizeOptions={[15, 25, 50]} />
          </div>
        </>
      )}
    </div>
  );
}
