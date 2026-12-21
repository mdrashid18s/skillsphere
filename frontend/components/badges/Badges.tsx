"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Crown, Lock, PartyPopper, X } from "lucide-react";
import { badgeService, type BadgeLevel, type BadgeSummary } from "@/services/badge.service";
import { practiceService } from "@/services/extras.service";
// Used only while rendering, so the import cycle (OverallRanking uses BadgeImage) is harmless.
import { PersonAvatar } from "@/components/leaderboard/OverallRanking";
import { RankArt } from "@/components/performance/PerformanceSummary";
import { useMyBadge } from "@/services/badgeStore";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";
import { withBase } from "@/utils/paths";

/** A badge picture (from config/badges.php); a coloured circle when a level has no picture. */
export function BadgeImage({ badge, className, locked = false }: { badge: Pick<BadgeLevel, "image" | "label" | "color">; className?: string; locked?: boolean }) {
  return badge.image ? (
    // eslint-disable-next-line @next/next/no-img-element -- small static picture from /public
    <img src={withBase(badge.image)} alt={badge.label} draggable={false} className={cn("select-none object-contain", locked && "opacity-35 grayscale", className)} />
  ) : (
    <span className={cn("grid place-items-center rounded-full text-[10px] font-bold text-white", locked && "opacity-35 grayscale", className)} style={{ background: badge.color ?? "#64748B" }}>
      {badge.label.slice(0, 1)}
    </span>
  );
}

/** "Bronze 4" pill in the badge's colour (next to a student's name). */
export function BadgePill({ badge, points, className }: { badge: Pick<BadgeLevel, "image" | "label" | "color">; points?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border bg-white py-0.5 pl-0.5 pr-2.5 text-xs font-bold", className)} style={{ borderColor: `${badge.color ?? "#64748B"}55`, color: badge.color ?? "#334155" }}>
      <BadgeImage badge={badge} className="h-6 w-6" />
      {badge.label}
      {points !== undefined && <span className="font-semibold text-navy-500">{`· ${points.toLocaleString("en-IN")} pts`}</span>}
    </span>
  );
}

/**
 * Beside the student's name: a big badge, the points filling a bar towards the next badge, and
 * "+90 pts to reach Bronze 2". Opens the full badge page.
 */
export function BadgeProgress({ data, className }: { data: BadgeSummary; className?: string }) {
  const color = data.badge.color ?? "#1C2541";
  return (
    <Link
      href="/badges"
      title="My badges"
      className={cn("group inline-flex items-center gap-3 rounded-2xl py-1 align-middle", className)}
    >
      <BadgeImage badge={data.badge} className="h-12 w-12 shrink-0 transition group-hover:scale-105" />
      <span className="flex min-w-0 flex-1 flex-col sm:min-w-[190px]">
        <span className="flex items-baseline justify-between gap-3">
          <span className="font-display text-[15px] font-bold leading-tight" style={{ color }}>
            {data.badge.label}
          </span>
          <span className="text-xs font-semibold tabular-nums text-navy-600">
            {data.next ? `${data.totalPoints.toLocaleString("en-IN")} / ${data.next.min.toLocaleString("en-IN")} pts` : `${data.totalPoints.toLocaleString("en-IN")} pts`}
          </span>
        </span>
        <span className="mt-1 block h-2 overflow-hidden rounded-full bg-navy-100">
          <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${data.next ? Math.max(data.progress, data.totalPoints > data.badge.min ? 3 : 0) : 100}%`, background: color }} />
        </span>
        <span className="mt-1 text-[11.5px] font-medium text-navy-600">
          {data.next ? (
            <>
              {`+${data.remaining.toLocaleString("en-IN")} pts to reach `}
              <b style={{ color: data.next.color ?? undefined }}>{data.next.label}</b>
            </>
          ) : (
            "Highest badge reached!"
          )}
        </span>
      </span>
    </Link>
  );
}

/**
 * The student's badge data (every student has one: new accounts start at Bronze 1). Shown at once from
 * the last visit and refreshed in the background (see services/badgeStore.ts).
 */
export { useMyBadge } from "@/services/badgeStore";

/** "+100 pts → Bronze 2": how many points to the next badge. */
export function NextBadgeChip({ data, className }: { data: BadgeSummary; className?: string }) {
  if (!data.next) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-navy-50 py-0.5 pl-2.5 pr-1 text-xs font-semibold text-navy-700 ring-1 ring-inset ring-navy-100", className)}>
      {`+${data.remaining.toLocaleString("en-IN")} pts →`}
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 font-bold" style={{ color: data.next.color ?? undefined }}>
        <BadgeImage badge={data.next} className="h-4 w-4" />
        {data.next.label}
      </span>
    </span>
  );
}

/**
 * Dashboard card: current badge, total points and the next goal with a progress bar
 * ("50 points remaining to unlock Bronze 5"), plus the tests counted. Opens the full badge page.
 */
export function BadgeCard({ data, link = true }: { data: BadgeSummary; link?: boolean }) {
  const color = data.badge.color ?? "#1C2541";
  const content = (
    <div className="flex items-start gap-3 sm:items-center sm:gap-4">
      <BadgeImage badge={data.badge} className="h-14 w-14 shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,0.12)] transition group-hover:scale-105 sm:h-16 sm:w-16" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="font-display text-lg font-extrabold leading-tight sm:text-xl" style={{ color }}>
            {data.badge.label}
            <span className="ml-2 text-xs font-semibold text-navy-500 sm:text-sm">{`${data.totalPoints.toLocaleString("en-IN")} pts`}</span>
          </p>
          {data.next && <p className="text-xs font-semibold tabular-nums text-navy-700 sm:text-sm">{`${data.totalPoints.toLocaleString("en-IN")} / ${data.next.min.toLocaleString("en-IN")} pts`}</p>}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <NextBadgeChip data={data} />
          <span className="text-xs text-navy-600">
            {data.next ? (
              <>
                <b className="text-navy-900">{`${data.remaining}`}</b> {`${data.remaining === 1 ? "pt" : "pts"} to ${data.next.label}`}
              </>
            ) : (
              <b className="text-navy-900">Highest badge reached!</b>
            )}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
          <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${data.progress}%`, background: color }} />
        </div>
        <p className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-navy-500">
          <span>{data.testsCounted ? `Points from ${data.testsCounted} ${data.testsCounted === 1 ? "test" : "tests"} · 71%+ earns points` : "Score 71%+ in a test to earn points."}</span>
          {link && (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-navy-700">
              All badges <ChevronRight className="h-3.5 w-3.5" />
            </span>
          )}
        </p>
      </div>
    </div>
  );

  if (link) {
    return (
      <Link href="/badges" className="no-hover group block rounded-xl border border-navy-100 bg-white p-3.5 shadow-card transition hover:border-navy-200 sm:rounded-2xl sm:p-4">
        {content}
      </Link>
    );
  }
  return content;
}

const POINTS_SEEN = (userId: string) => `ss_points_seen_${userId}`;

/** The student's leaderboard card in the points popup. */
interface PointsCard {
  name: string;
  city: string | null;
  avatarUrl: string | null;
  points: number;
  gained: number;
  rank: number | null;
  badge: BadgeLevel | null;
  percentage: number | null;
}

const pct = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * When the student earns points, their leaderboard card pops up for 2 seconds: photo with the rank cup,
 * name, city, points, badge and overall %, with "+15". The card is not shown anywhere else.
 * The points last shown are remembered in the browser per account; the first visit only remembers them.
 */
export function PointsPopup() {
  const { user, profile } = useAuth();
  const data = useMyBadge().data;
  const [card, setCard] = useState<PointsCard | null>(null);

  useEffect(() => {
    if (!data || !user) return;
    const key = POINTS_SEEN(String(user.id));
    let seen: number | null = null;
    try {
      const raw = localStorage.getItem(key);
      seen = raw === null ? null : Number(raw);
      localStorage.setItem(key, String(data.totalPoints));
    } catch {
      return; // private mode: nothing to compare with
    }
    if (seen === null || !Number.isFinite(seen) || data.totalPoints <= seen) return;
    const gained = data.totalPoints - seen;
    // The rank, level and % come from the leaderboard. Not cancelled on clean-up, so StrictMode's
    // second run (which finds nothing new) can't lose the popup.
    void practiceService
      .overallRank()
      .catch(() => null)
      .then((d) => {
        const me = d?.me;
        const row = d?.rows.find((r) => r.isMe);
        setCard({
          name: row?.name ?? user.name,
          city: row?.city ?? profile?.city ?? null,
          avatarUrl: row?.avatarUrl ?? profile?.avatarUrl ?? null,
          points: data.totalPoints,
          gained,
          rank: me?.ranked && me.rank ? me.rank : null,
          badge: data.badge,
          percentage: row?.percentage ?? me?.percentage ?? null,
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, user]);

  // A separate timer, so a re-run of the effect above can't leave the popup open.
  useEffect(() => {
    if (!card) return;
    const t = setTimeout(() => setCard(null), 2000);
    return () => clearTimeout(t);
  }, [card]);

  const first = card?.rank === 1;
  return (
    <AnimatePresence>
      {card && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setCard(null)}
          className="fixed inset-0 z-[90] grid place-items-center bg-navy-900/30 p-4 backdrop-blur-[2px] print:hidden"
        >
          <motion.div
            initial={{ scale: 0.85, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: -8 }}
            transition={{ type: "spring", stiffness: 320, damping: 22 }}
            className={cn(
              "relative flex w-full max-w-xs flex-col items-center rounded-2xl border px-6 pb-6 pt-7 text-center shadow-2xl",
              first ? "border-amber-200 bg-gradient-to-b from-amber-50 to-white" : "border-navy-100 bg-white",
            )}
          >
            {first && <Crown className="absolute -top-3 h-6 w-6 text-amber-500" aria-hidden />}
            <span className="absolute right-3 top-3 rounded-full bg-success-50 px-2 py-0.5 text-xs font-bold tabular-nums text-success-700">{`+${card.gained.toLocaleString("en-IN")}`}</span>
            <div className="relative">
              <PersonAvatar name={card.name} src={card.avatarUrl} me className="h-20 w-20 text-xl" />
              {card.rank && <RankArt position={card.rank} className="absolute -bottom-2 -right-3 h-9 w-9" />}
            </div>
            <p className="mt-4 max-w-full truncate font-semibold text-navy-900">{card.name}</p>
            {card.city && <p className="max-w-full truncate text-xs text-navy-500">{card.city}</p>}
            <p className="mt-2 font-display text-3xl font-extrabold tabular-nums text-navy-900">{`${card.points.toLocaleString("en-IN")} pts`}</p>
            {(card.badge || card.percentage !== null) && (
              <p className="mt-1 flex items-center gap-1.5 text-xs tabular-nums text-navy-500">
                {card.badge && (
                  <span className="inline-flex items-center gap-1 font-semibold" style={{ color: card.badge.color ?? undefined }}>
                    <BadgeImage badge={card.badge} className="h-5 w-5" />
                    {card.badge.label}
                  </span>
                )}
                {card.percentage !== null && `${pct(card.percentage)}%`}
              </p>
            )}
            <span className="mt-2 rounded-full bg-accent-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">You</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** "Congratulations! You unlocked Bronze 2." — shown once, never blocks the page. */
export function BadgeCelebration({ data }: { data: BadgeSummary | null }) {
  const [shown, setShown] = useState<BadgeLevel | null>(null);
  useEffect(() => {
    const latest = data?.newUnlocks.at(-1);
    if (!latest) return;
    setShown(latest);
    void badgeService.seen().catch(() => undefined);
    const t = setTimeout(() => setShown(null), 9000);
    return () => clearTimeout(t);
  }, [data]);

  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ type: "spring", stiffness: 380, damping: 26 }}
          className="fixed inset-x-0 top-20 z-[80] mx-auto w-[calc(100%-2rem)] max-w-md"
        >
          <div className="flex items-center gap-4 overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-white to-amber-50 p-4 shadow-2xl">
            <motion.span initial={{ rotate: -20, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 12, delay: 0.1 }}>
              <BadgeImage badge={shown} className="h-16 w-16" />
            </motion.span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">
                <PartyPopper className="h-4 w-4" /> Congratulations!
              </p>
              <p className="mt-0.5 font-display text-base font-bold text-navy-900">{`You unlocked ${shown.label}.`}</p>
            </div>
            <button type="button" onClick={() => setShown(null)} className="rounded-lg p-1 text-navy-400 hover:bg-navy-50 hover:text-navy-700" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Profile section: current badge, every badge (unlocked or locked), highest reached and the points history. */
export function BadgeCollection({ data }: { data: BadgeSummary }) {
  // One tile per tier: its highest unlocked level, or its first level when still locked.
  const tiers = Array.from(new Set(data.collection.map((c) => c.tier))).map((tier) => {
    const levels = data.collection.filter((c) => c.tier === tier);
    const reached = levels.filter((l) => l.unlocked);
    return { tier, show: reached.at(-1) ?? levels[0], unlocked: reached.length, total: levels.length, levels };
  });

  return (
    <div id="badges" className="scroll-mt-24 space-y-3">
      <section className="no-hover rounded-xl border border-navy-100 bg-white p-3.5 shadow-card sm:rounded-2xl sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 pb-2">
          <h2 className="font-display text-base font-bold text-navy-900 sm:text-lg">Current badge</h2>
          <p className="text-xs text-navy-500 sm:text-sm">
            Highest: <b className="text-navy-900">{data.badge.label}</b>
          </p>
        </div>
        <BadgeCard data={data} link={false} />
      </section>

      {/* Badge collection: Bronze, Silver, Gold, Diamond, Master, Grand Master */}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {tiers.map((t) => (
          <li key={t.tier} className={cn("flex flex-col items-center rounded-xl border p-2.5 text-center shadow-card", t.unlocked ? "border-navy-100 bg-white" : "border-dashed border-navy-200 bg-white/70")}>
            <span className="relative">
              <BadgeImage badge={t.show} locked={!t.unlocked} className="h-12 w-12 sm:h-14 sm:w-14" />
              {!t.unlocked && (
                <span className="absolute inset-0 grid place-items-center">
                  <Lock className="h-4 w-4 text-navy-500" />
                </span>
              )}
            </span>
            <p className="mt-1.5 text-xs font-bold leading-tight sm:text-[13px]" style={{ color: t.unlocked ? (t.show.color ?? undefined) : undefined }}>
              {t.show.tierName}
            </p>
            <p className="text-[10.5px] text-navy-500">{t.total > 1 ? `${t.unlocked}/${t.total}` : t.unlocked ? "Unlocked" : `${t.levels[0].min.toLocaleString("en-IN")} pts`}</p>
            {t.total > 1 && (
              <span className="mt-1 flex gap-0.5">
                {t.levels.map((l) => (
                  <span key={l.level} title={`${l.label} · ${l.min}+ pts`} className="h-1 w-2.5 rounded-full" style={{ background: l.unlocked ? (l.color ?? "#1C2541") : "#E2E8F0" }} />
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>

      {/* How points are earned */}
      <div className="rounded-xl border border-navy-100 bg-white px-3.5 py-2.5 shadow-card sm:px-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-navy-500">Points for each test</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {[...data.rules]
            .sort((a, b) => a.min - b.min)
            .map((r) => (
              <span key={r.min} className="rounded-lg bg-surface px-2 py-0.5 text-[11.5px] font-medium text-navy-700 ring-1 ring-inset ring-navy-100">{`${r.min}–${r.max}% → ${r.points} ${r.points === 1 ? "pt" : "pts"}`}</span>
            ))}
        </div>
      </div>

      {/* Points history: each entry as its own compact card */}
      <div>
        <h3 className="mb-2 px-0.5 font-display text-sm font-bold text-navy-900">Points history</h3>
        {data.history.length ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {data.history.map((h, i) => (
              <li key={`${h.attemptId}-${i}`} className="flex items-center justify-between gap-2.5 rounded-xl border border-navy-100 bg-white px-3 py-2 text-sm shadow-card sm:px-3.5 sm:py-2.5">
                <div className="min-w-0 flex-1">
                  {h.attemptId ? (
                    <Link href={`/results/${h.attemptId}`} className="line-clamp-2 text-[13px] font-semibold leading-snug text-navy-900 hover:underline">
                      {h.testTitle ?? "Test"}
                    </Link>
                  ) : (
                    <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-navy-900">{h.testTitle ?? "Test"}</span>
                  )}
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-navy-500">
                    {h.date && <span>{formatDate(h.date)}</span>}
                    {h.date && <span aria-hidden>·</span>}
                    <span className="tabular-nums text-navy-600">{`${h.percentage}%`}</span>
                  </span>
                </div>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums", h.points ? "bg-success-50 text-success-700" : "bg-navy-50 text-navy-500")}>
                  {`+${h.points} pts`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-navy-100 bg-white px-3.5 py-3 text-sm text-navy-500 shadow-card">
            Score 71% or more in a test to earn your first points.
          </p>
        )}
      </div>
    </div>
  );
}
