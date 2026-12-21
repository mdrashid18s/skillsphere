import type { ReviewedQuestion, TestResult } from "@/types/result";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoResults } from "./demo/api";

export const resultService = {
  /** GET /results/{attemptId} */
  /** `viewAs`: an admin reading the student's result (read-only). */
  get: (attemptId: string, viewAs?: string): Promise<TestResult> => (DEMO_MODE ? demoResults.get(attemptId) : http.get(`/results/${attemptId}`, { viewAs })),
  /** GET /results/{attemptId}/review – correct answers + explanations, post-submission only. */
  review: (attemptId: string, viewAs?: string): Promise<ReviewedQuestion[]> =>
    DEMO_MODE ? demoResults.review(attemptId) : http.get(`/results/${attemptId}/review`, { viewAs }),
};
