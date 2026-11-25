import type { DashboardSummary } from "@/types/dashboard";
import type { SkillScoreOverview } from "@/types/skill";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoInsights } from "./demo/api";

export const insightsService = {
  /** GET /dashboard */
  dashboard: (): Promise<DashboardSummary> => (DEMO_MODE ? demoInsights.dashboard() : http.get("/dashboard")),
  /** GET /skill-score */
  skill: (): Promise<SkillScoreOverview> => (DEMO_MODE ? demoInsights.skill() : http.get("/skill-score")),
};
