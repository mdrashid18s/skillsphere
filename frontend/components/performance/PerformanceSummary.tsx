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

/*
 * Performance page header: overall percentage with its band, the rank tiers (the student's own tier
 * lights up, with "Rank X of N students"), and a strip with practice tests, topic tests and the best score.
 */

type Tier = {
  key: string;
  badge: string;
  label: string;
  note: string;
  max: number;
  kind: "cup" | "medal";
  color: [string, string, string];
  pill: string;
};

// Colours: [light, main, dark] for the trophy / medal art.
const TIERS: Tier[] = [
  {
    key: "1",
    badge: "1st",
    label: "Top 1",
    note: "Champion",
    max: 1,
    kind: "cup",
    color: ["#FDE68A", "#F59E0B", "#B45309"],
    pill: "bg-amber-100 text-amber-900",
  },
  {
    key: "2",
    badge: "2nd",
    label: "Top 2",
    note: "Excellent",
    max: 2,
    kind: "cup",
    color: ["#F8FAFC", "#CBD5E1", "#64748B"],
    pill: "bg-slate-200 text-slate-800",
  },
  {
    key: "3",
    badge: "3rd",
    label: "Top 3",
    note: "Great",
    max: 3,
    kind: "cup",
    color: ["#FED7AA", "#EA8A4B", "#9A3412"],
    pill: "bg-orange-100 text-orange-900",
  },
  {
    key: "10",
    badge: "Top 10",
    label: "",
    note: "Good",
    max: 10,
    kind: "medal",
    color: ["#BFDBFE", "#3B82F6", "#1D4ED8"],
    pill: "bg-blue-100 text-blue-900",
  },
  {
    key: "50",
    badge: "Top 50",
    label: "",
    note: "Better",
    max: 50,
    kind: "medal",
    color: ["#E9D5FF", "#A855F7", "#7E22CE"],
    pill: "bg-purple-100 text-purple-900",
  },
  {
    key: "100",
    badge: "Top 100",
    label: "",
    note: "Well done",
    max: 100,
    kind: "medal",
    color: ["#BFDBFE", "#3B82F6", "#1D4ED8"],
    pill: "bg-blue-100 text-blue-900",
  },
];

/** The tier a rank falls in (null above 100). */
function tierOf(position: number | undefined): string | null {
  if (!position) return null;
  return TIERS.find((t) => position <= t.max)?.key ?? null;
}

/** The tier of a rank: badge ("1st", "Top 10") and name ("Top 1 · Champion", "Good"); null above 100. */
export function rankTier(
  position: number | undefined,
): { badge: string; name: string } | null {
  const t = TIERS.find((x) => x.key === tierOf(position));
  return t
    ? { badge: t.badge, name: t.label ? `${t.label} · ${t.note}` : t.note }
    : null;
}

/** The trophy (top 3) or medal (top 10 / 50 / 100) for a rank; a grey medal below that. */
export function RankArt({
  position,
  className,
}: {
  position: number;
  className?: string;
}) {
  const t = TIERS.find((x) => x.key === tierOf(position));
  return (
    <span
      className={cn(
        "block drop-shadow-[0_6px_10px_rgba(0,0,0,0.15)]",
        className,
      )}
      aria-hidden
    >
      {t ? (
        t.kind === "cup" ? (
          <Cup tierKey={t.key} />
        ) : (
          <Medal c={t.color} id={`art-${t.key}`} />
        )
      ) : (
        <Medal c={["#E2E8F0", "#94A3B8", "#64748B"]} id="art-none" />
      )}
    </span>
  );
}

const CUP_SRC: Record<string, string> = {
  "1": "/rank-1-cup.png",
  "2": "/rank-2-cup.png",
  "3": "/rank-3-cup.png",
};

function Cup({ tierKey }: { tierKey: string }) {
  return (
    <img
      src={CUP_SRC[tierKey] ?? "/rank-1-cup.png"}
      alt=""
      className="h-full w-full select-none object-contain"
      draggable={false}
      aria-hidden
    />
  );
}

function Medal({ c, id }: { c: Tier["color"]; id: string }) {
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
      <circle
        cx="32"
        cy="40"
        r="13"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
        opacity=".6"
      />
      <path
        d="M32 31.5l2.7 5.5 6 .9-4.35 4.2 1 6-5.35-2.8-5.35 2.8 1-6-4.35-4.2 6-.9z"
        fill="#fff"
      />
    </svg>
  );
}

export function PerformanceSummary({ p }: { p: Progress }) {
  const band = p.overall ? BAND[p.overall.band] : null;
  const tier = TIERS.find((t) => t.key === tierOf(p.rank?.position)) ?? null;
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
        <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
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
                "mt-4 font-display text-[44px] font-extrabold leading-none tabular-nums",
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

          {p.rank && (
            <Link
              href="/leaderboard"
              title="Your rank · open the leaderboard"
              className="group flex shrink-0 items-center gap-5 sm:mr-4"
            >
              <span className="h-36 w-36 drop-shadow-[0_10px_16px_rgba(0,0,0,0.18)] transition group-hover:scale-105">
                {tier ? (
                  tier.kind === "cup" ? (
                    <Cup tierKey={tier.key} />
                  ) : (
                    <Medal c={tier.color} id={tier.key} />
                  )
                ) : (
                  <Medal c={["#E2E8F0", "#94A3B8", "#64748B"]} id="none" />
                )}
              </span>
              <span>
                <span className="block font-display text-[48px] font-extrabold leading-none tabular-nums text-navy-900">
                  #{p.rank.position}
                </span>
                <span className="mt-1.5 block text-sm font-medium text-navy-500">{`of ${p.rank.of} ${p.rank.of === 1 ? "student" : "students"}`}</span>
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Practice tests · topic tests · best score: one look for all three, only the icon differs. */}
      <div className="grid divide-y divide-navy-100 border-t border-navy-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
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
            className="flex items-center gap-4 px-5 py-4 sm:px-6"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-royal-50 text-royal-600">
              <s.icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-navy-900">{s.title}</p>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className="font-display text-2xl font-bold tabular-nums text-navy-900">
                  {s.value}
                </span>
                {s.unit && (
                  <span className="text-xs font-medium text-navy-500">{s.unit}</span>
                )}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
