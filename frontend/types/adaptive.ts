import type { Difficulty } from "./test";

/**
 * Statistics kept per scope: Class/Exam + Subject + Topic + Subtopic.
 * Mirrors the `difficulty_settings` / `performance_analytics` tables.
 */
export interface DifficultyScopeStats {
  scopeKey: string; // e.g. "exam:neet|physics|kinematics|projectile-motion"
  scopeLabel: string;
  sampleSize: number; // answered questions in rolling window
  uniqueStudents: number;
  correctRate: number; // 0..1
  /** Current mix used when generating a new test for this scope. */
  distribution: Record<Difficulty, number>; // fractions summing to 1
  /** Engine recommendation after applying thresholds. */
  recommendation: "increase" | "hold" | "decrease" | "insufficient_data";
  lastRecalculatedAt: string;
}

export interface AdaptiveEngineConfig {
  /** Minimum answered questions in scope before difficulty may change. */
  minSampleSize: number;
  /** Minimum distinct students contributing to the sample. */
  minUniqueStudents: number;
  /** Correct-rate above which difficulty shifts harder. */
  increaseThreshold: number;
  /** Correct-rate below which difficulty shifts easier. */
  decreaseThreshold: number;
  /** Max fraction moved between difficulty buckets per recalculation. */
  maxStep: number;
  /** Rolling window in days used for statistics. */
  windowDays: number;
  /** Weight of the individual student's mastery vs scope average (0..1). */
  personalWeight: number;
  /** Strategy identifier – "threshold" today, "irt_2pl" later. */
  strategy: "threshold" | "irt_1pl" | "irt_2pl";
}
