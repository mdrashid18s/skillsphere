import type { TestSelection } from "@/types/catalog";
import type { AttemptListItem, SaveAnswerPayload, SaveAnswerResponse, TestAttempt, TestSummaryConfig } from "@/types/test";
import type { TestResult } from "@/types/result";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoTests } from "./demo/api";

export const testService = {
  /** GET /tests/config – question count, duration, marking scheme. */
  config: (): Promise<TestSummaryConfig> => (DEMO_MODE ? demoTests.config() : http.get("/tests/config")),

  /** POST /attempts – server generates the adaptive paper and fixes started_at / expires_at. */
  start: (sel: TestSelection): Promise<TestAttempt> =>
    DEMO_MODE
      ? demoTests.start(sel)
      : http.post("/attempts", {
          category: sel.category,
          class_id: sel.classId,
          board_id: sel.boardId,
          exam_id: sel.examId,
          subject_id: sel.subjectId,
          topic_id: sel.topicId,
          subtopic_id: sel.subtopicId,
          mode: sel.mode ?? "topic",
          year: sel.year ? Number(sel.year) : undefined,
        }),

  /** GET /attempts/active – the student's in-progress attempt, if any. */
  active: (): Promise<TestAttempt | null> => (DEMO_MODE ? demoTests.active() : http.get("/attempts/active")),

  /** GET /attempts/{id} – used to restore state after refresh. */
  get: (id: string): Promise<TestAttempt> => (DEMO_MODE ? demoTests.get(id) : http.get(`/attempts/${id}`)),

  /** PUT /attempts/{id}/answers/{questionId} – idempotent autosave. */
  saveAnswer: (id: string, p: SaveAnswerPayload): Promise<SaveAnswerResponse> =>
    DEMO_MODE
      ? demoTests.saveAnswer(id, p)
      : http.put(`/attempts/${id}/answers/${p.questionId}`, {
          selected_option: p.selected,
          marked_for_review: p.markedForReview,
          time_spent: p.timeSpent,
        }, { timeout: 8000 }),

  /** POST /attempts/{id}/submit */
  submit: (id: string): Promise<TestResult> => (DEMO_MODE ? demoTests.submit(id) : http.post(`/attempts/${id}/submit`)),

  /** GET /attempts – the student's history. */
  list: (): Promise<AttemptListItem[]> => (DEMO_MODE ? demoTests.list() : http.get("/attempts")),
};
