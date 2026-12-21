import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Star,
  Target,
  TrendingUp,
} from "lucide-react";
import type { Progress } from "@/services/insights.service";
import { BAND } from "@/components/dashboard/SubjectPerformance";
import { formatOneDecimal } from "@/utils/format";
import { cn } from "@/utils/cn";
import { NO_TIER_COLOR, tierForRank, type RankTier } from "@/config/rankTiers";
import { withBase } from "@/utils/paths";

/*
 * Performance page header: overall percentage with its band, the rank tiers (the student's own tier
 * lights up, with "Rank X of N students"), and a strip with practice tests, topic tests and the best score.
 */

/** The tier of a rank: badge ("1st", "Top 10") and name ("Top 1 · Champion", "Good"); null below the last tier. */
export function rankTier(position: number | undefined): { badge: string; name: string } | null {
  const t = tierForRank(position);
  return t ? { badge: t.badge, name: t.label ? `${t.label} · ${t.note}` : t.note } : null;
}

/** The cup or medal for a rank, as set in config/rankTiers.ts (a grey medal below the last tier). */
export function RankArt({ position, className }: { position: number; className?: string }) {
  const t = tierForRank(position);
  return (
    <span className={cn("block drop-shadow-[0_6px_10px_rgba(0,0,0,0.15)]", className)} aria-hidden>
      {t?.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- small static picture from /public
        <img src={withBase(t.image)} alt="" className="h-full w-full select-none object-contain" draggable={false} />
      ) : (
        <Medal c={t?.color ?? NO_TIER_COLOR} id={`art-${t?.key ?? "none"}`} />
      )}
    </span>
  );
}

function Medal({ c, id }: { c: RankTier["color"]; id: string }) {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={`medal-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c[0]} />
          <stop offset="0.5" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
      </defs>
      {/* ribbon */}
      <path d="M20 4h10l6 18h-10z" fill={c[2]} />
      <path d="M44 4H34l-6 18h10z" fill={c[1]} />
      {/* disc */}
      <circle cx="32" cy="40" r="18" fill={`url(#medal-${id})`} />
      <circle cx="32" cy="40" r="13" fill="none" stroke="#fff" strokeWidth="2" opacity=".6" />
      <path d="M32 31.5l2.7 5.5 6 .9-4.35 4.2 1 6-5.35-2.8-5.35 2.8 1-6-4.35-4.2 6-.9z" fill="#fff" />
    </svg>
  );
}

/** `rank`: the leaderboard rank (useOverallStanding); null until the student is ranked. */
export function PerformanceSummary({ p, rank }: { p: Progress; rank: { position: number; of: number } | null }) {
  const band = p.overall ? BAND[p.overall.band] : null;
  const practice = p.tests.filter((t) => t.mode === "practice").length;
  const topic = p.tests.filter((t) => t.mode === "topic").length;
  const bestTest = p.tests.length
    ? p.tests.reduce((best, t) => (t.score >= best.score ? t : best), p.tests[0])
    : null;
  const pill =
    p.overall?.band === "proficient"
      ? "bg-emerald-50 text-emerald-700"
      : p.overall?.band === "progressing"
        ? "bg-amber-50 text-amber-700"
        : "bg-danger-50 text-danger-700";
  const big =
    p.overall?.band === "proficient"
      ? "text-emerald-600"
      : p.overall?.band === "progressing"
        ? "text-amber-600"
        : "text-danger-600";

  return (
    <div className="no-hover overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
      <div>
        {/* Overall percentage on the left, the rank (big trophy / medal) on the right. */}
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-danger-50 text-danger-600">
                <TrendingUp className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-[15px] font-bold text-navy-900">
                  Overall Percentage
                </p>
                <p className="text-xs text-navy-500">
                  Your progress across all attempted tests
                </p>
              </div>
            </div>
            <p
              className={cn(
                "mt-3 font-display text-[36px] font-extrabold leading-none tabular-nums",
                p.overall ? big : "text-navy-300",
              )}
            >
              {p.overall ? `${formatOneDecimal(p.overall.score)}%` : "—"}
            </p>
            {band && (
              <span
                className={cn(
                  "mt-3 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-semibold",
                  pill,
                )}
              >
                {p.overall?.band === "proficient" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}{" "}
                {band.label}
              </span>
            )}
            <div className="mt-4 h-2 max-w-md overflow-hidden rounded-full bg-navy-100">
              <div
                className={cn(
                  "h-full rounded-full",
                  band?.dot ?? "bg-navy-200",
                )}
                style={{
                  width: `${Math.max(p.overall?.score ? 2 : 0, Math.min(100, p.overall?.score ?? 0))}%`,
                }}
              />
            </div>
            <p className="mt-2 text-xs text-navy-500">
              Overall average performance
            </p>
          </div>

          {rank && (
            <Link
              href="/leaderboard"
              title="Your rank · open the leaderboard"
              className="group flex shrink-0 items-center gap-5 sm:mr-4"
            >
              <RankArt position={rank.position} className="h-36 w-36 drop-shadow-[0_10px_16px_rgba(0,0,0,0.18)] transition group-hover:scale-105" />
              <span>
                <span className="block font-display text-[48px] font-extrabold leading-none tabular-nums text-navy-900">
                  #{rank.position}
                </span>
                <span className="mt-1.5 block text-sm font-medium text-navy-500">{`of ${rank.of} ${rank.of === 1 ? "student" : "students"}`}</span>
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Practice tests · topic tests · best score: one look for all three, only the icon differs.
          Always one row of three; phones put the icon above the text so each cell stays readable. */}
      <div className="grid grid-cols-3 divide-x divide-navy-100 border-t border-navy-100">
        {[
          {
            icon: ClipboardList,
            title: "Practice Tests",
            value: practice,
            unit: "Completed",
          },
          {
            icon: Target,
            title: "Topic Tests",
            value: topic,
            unit: "Completed",
          },
          {
            icon: Star,
            title: "Best Score",
            value: p.best === null ? "—" : `${formatOneDecimal(p.best)}%`,
            unit: bestTest?.subject ?? "",
          },
        ].map((s) => (
          <div
            key={s.title}
            className="flex min-w-0 flex-col items-start gap-2 px-3 py-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-4"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-royal-50 text-royal-600 sm:h-11 sm:w-11 sm:rounded-xl">
              <s.icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <div className="min-w-0">
              <p className="break-words text-[12px] font-semibold leading-tight text-navy-900 sm:text-sm">{s.title}</p>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className="font-display text-[20px] font-bold tabular-nums text-navy-900 sm:text-2xl">
                  {s.value}
                </span>
                {s.unit && (
                  <span className="min-w-0 break-words text-[11px] font-medium text-navy-500 sm:text-xs">{s.unit}</span>
                )}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
