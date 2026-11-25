import type { ReviewedQuestion, TestResult } from "@/types/result";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoResults } from "./demo/api";

export const resultService = {
  /** GET /results/{attemptId} */
  get: (attemptId: string): Promise<TestResult> => (DEMO_MODE ? demoResults.get(attemptId) : http.get(`/results/${attemptId}`)),
  /** GET /results/{attemptId}/review – correct answers + explanations, post-submission only. */
  review: (attemptId: string): Promise<ReviewedQuestion[]> => (DEMO_MODE ? demoResults.review(attemptId) : http.get(`/results/${attemptId}/review`)),
};
