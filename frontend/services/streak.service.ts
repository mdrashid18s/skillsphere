import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoInsights } from "./demo/api";

/** The practice streak (rules live in backend/app/Services/Scoring/StreakService.php). */
export interface StreakSummary {
  /** Different days with a completed test in the current unbroken run (0 when no active streak). */
  days: number;
  isActive: boolean;
  longestDays: number;
  lastTestAt: string | null;
  /** When the streak ends unless another test is completed (Sunday hours are not counted). */
  expiresAt: string | null;
  secondsLeft: number;
  startedAt: string | null;
  restDayToday: boolean;
  /** Hours a completed test keeps the streak alive (30). */
  windowHours: number;
  testDaysThisRun: string[];
}

export const streakService = {
  /** GET /streak */
  get: (): Promise<StreakSummary> =>
    DEMO_MODE
      ? // Demo mode has no timestamps: show the day count only.
        demoInsights.dashboard().then((d) => ({
          days: d.streakDays,
          isActive: d.streakDays > 0,
          longestDays: d.streakDays,
          lastTestAt: null,
          expiresAt: null,
          secondsLeft: 0,
          startedAt: null,
          restDayToday: new Date().getDay() === 0,
          windowHours: 30,
          testDaysThisRun: [],
        }))
      : http.get("/streak"),
};
