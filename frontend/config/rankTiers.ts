/**
 * Rank rewards — the cup or medal a student gets for their place in their course
 * (Dashboard rank card, Performance page, Leaderboard).
 *
 * Edit this file to change them at any time:
 *  - `max`:   the tier covers ranks up to and including this number (tiers are checked top to bottom);
 *  - `image`: a picture in frontend/public (e.g. "/ranks/cup-gold.png"); leave it out to draw a medal
 *             in the `color` shades instead;
 *  - `badge`, `label`, `note`: the texts shown with it ("1st", "Top 1", "Champion").
 * Ranks below the last tier get the `NO_TIER` grey medal.
 */

export interface RankTier {
  key: string;
  /** Short badge text, e.g. "1st" or "Top 10". */
  badge: string;
  /** Optional heading, e.g. "Top 1". */
  label: string;
  /** Praise word, e.g. "Champion". */
  note: string;
  /** Highest (worst) rank in this tier. */
  max: number;
  /** Picture of the cup / medal (in frontend/public). Without it a medal is drawn. */
  image?: string;
  /** [light, main, dark] shades for a drawn medal. */
  color: [string, string, string];
  /** Tailwind classes for the small badge pill. */
  pill: string;
}

export const RANK_TIERS: RankTier[] = [
  { key: "1", badge: "1st", label: "Top 1", note: "Champion", max: 1, image: "/ranks/cup-gold.png", color: ["#FDE68A", "#F59E0B", "#B45309"], pill: "bg-amber-100 text-amber-900" },
  { key: "2", badge: "2nd", label: "Top 2", note: "Excellent", max: 2, image: "/rank-2-cup.png", color: ["#F8FAFC", "#CBD5E1", "#64748B"], pill: "bg-slate-200 text-slate-800" },
  { key: "3", badge: "3rd", label: "Top 3", note: "Great", max: 3, image: "/rank-3-cup.png", color: ["#FED7AA", "#EA8A4B", "#9A3412"], pill: "bg-orange-100 text-orange-900" },
  { key: "10", badge: "Top 10", label: "", note: "Good", max: 10, color: ["#BFDBFE", "#3B82F6", "#1D4ED8"], pill: "bg-blue-100 text-blue-900" },
  { key: "50", badge: "Top 50", label: "", note: "Better", max: 50, color: ["#E9D5FF", "#A855F7", "#7E22CE"], pill: "bg-purple-100 text-purple-900" },
  { key: "100", badge: "Top 100", label: "", note: "Well done", max: 100, color: ["#BFDBFE", "#3B82F6", "#1D4ED8"], pill: "bg-blue-100 text-blue-900" },
];

/** The medal for ranks below every tier. */
export const NO_TIER_COLOR: [string, string, string] = ["#E2E8F0", "#94A3B8", "#64748B"];

/** The tier a rank falls in (null below the last tier). */
export function tierForRank(position: number | undefined | null): RankTier | null {
  if (!position) return null;
  return RANK_TIERS.find((t) => position <= t.max) ?? null;
}
