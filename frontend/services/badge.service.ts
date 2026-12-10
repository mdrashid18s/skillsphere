import { http } from "./http";
import { DEMO_MODE } from "@/utils/config";

/** One badge level, e.g. "Bronze 4" (rules come from the admin Points & Badges page). */
export interface BadgeLevel {
  tier: string;
  tierName: string;
  level: number;
  label: string;
  min: number;
  max: number | null;
  image: string | null;
  color: string | null;
}

export interface BadgeSummary {
  /** The points & badges system is switched on (admin). When off, no badge is shown anywhere. */
  enabled: boolean;
  /** The student's course earns points (Classes 1–8 by default). */
  eligible: boolean;
  totalPoints: number;
  badge: BadgeLevel;
  next: BadgeLevel | null;
  /** Points still needed for the next level. */
  remaining: number;
  /** 0–100, from the current level's start to the next level. */
  progress: number;
  collection: (BadgeLevel & { unlocked: boolean; unlockedAt: string | null })[];
  history: { testTitle: string | null; attemptId: string | null; date: string | null; percentage: number; points: number }[];
  testsCounted: number;
  /** Levels reached since the last visit: shown once as a celebration. */
  newUnlocks: BadgeLevel[];
  rules: PointBand[];
}

/** Points for a test whose whole-number percentage is min–max. */
export interface PointBand {
  min: number;
  max: number;
  points: number;
}

/** A badge tier (Bronze … Grand Master). It starts where the one before ends: from + levels × step. */
export interface BadgeTierRule {
  key: string;
  name: string;
  from: number;
  levels: number;
  /** Points per level; null only for the last tier with one level. */
  step: number | null;
  image: string | null;
  color: string | null;
}

export interface BadgeRules {
  enabled: boolean;
  classLevels: number[];
  examIds: number[];
  freeTests: boolean;
  allPlans: boolean;
  planIds: number[];
  points: PointBand[];
  tiers: BadgeTierRule[];
}

export interface BadgeAdminData {
  rules: BadgeRules;
  levels: BadgeLevel[];
  options: {
    classes: { level: number; name: string }[];
    exams: { id: number; name: string }[];
    plans: { id: number; name: string; category: "class" | "entrance"; course: string | null; classLevel: number | null; examId: number | null; price: number; isActive: boolean }[];
  };
  stats: { studentsWithPoints: number; pointsAwarded: number; testsCounted: number; byTier: Record<string, number> };
  recalculated?: { students: number; awarded: number };
}

export const badgeService = {
  /** GET /badges */
  mine: (): Promise<BadgeSummary | null> => (DEMO_MODE ? Promise.resolve(null) : http.get("/badges")),
  /** POST /badges/seen — the celebration was shown. */
  seen: (): Promise<void> => (DEMO_MODE ? Promise.resolve() : http.post("/badges/seen")),
};

/** Admin Points & Badges page. */
export const adminBadgeService = {
  get: (): Promise<BadgeAdminData> => http.get("/admin/badges"),
  save: (rules: BadgeRules): Promise<BadgeAdminData> => http.put("/admin/badges", rules),
  reset: (): Promise<BadgeAdminData> => http.post("/admin/badges/reset"),
  recalculate: (): Promise<BadgeAdminData> => http.post("/admin/badges/recalculate"),
};
