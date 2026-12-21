import type { TestSelection } from "@/types/catalog";
import type { AttemptListItem, SaveAnswerPayload, SaveAnswerResponse, TestAttempt, TestSummaryConfig } from "@/types/test";
import type { TestResult } from "@/types/result";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { invalidateSubscriptionCache } from "./subscription.service";
import { demoTests } from "./demo/api";

export const testService = {
  /** GET /tests/config – question count, duration, marking scheme (of a class or exam when given). */
  config: (course?: { classId?: string; examId?: string }): Promise<TestSummaryConfig> => {
    if (DEMO_MODE) return demoTests.config();
    const q = course?.classId ? `?class_id=${encodeURIComponent(course.classId)}` : course?.examId ? `?exam_id=${encodeURIComponent(course.examId)}` : "";
    return http.get(`/tests/config${q}`);
  },

  /** POST /attempts – server generates the adaptive paper and fixes started_at / expires_at. */
  start: async (sel: TestSelection): Promise<TestAttempt> => {
    if (DEMO_MODE) return demoTests.start(sel);
    const attempt = await http.post<TestAttempt>("/attempts", {
      category: sel.category,
      class_id: sel.classId,
      board_id: sel.boardId,
      exam_id: sel.examId,
      subject_id: sel.subjectId,
      // Topic test: the whole topic. Practice test: whole subject. PYQ: previous year questions (+ optional year).
      topic_id: sel.mode === "practice" || sel.mode === "pyq" ? undefined : sel.topicId,
      mode: sel.mode === "practice" || sel.mode === "pyq" ? sel.mode : "topic",
      level: sel.mode === "practice" ? (sel.level ?? "easy") : undefined,
      year: sel.mode === "pyq" && sel.year && sel.year !== "all" ? Number(sel.year) : undefined,
    });
    invalidateSubscriptionCache();
    return attempt;
  },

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
          answered_at: p.answeredAt,
        }, { timeout: 8000 }),

  /** POST /attempts/{id}/submit — reason "left_window": the student left the test screen. */
  submit: async (id: string, reason?: "left_window"): Promise<TestResult> => {
    if (DEMO_MODE) return demoTests.submit(id);
    const res = await http.post<TestResult>(`/attempts/${id}/submit`, reason ? { reason } : undefined, { keepalive: !!reason });
    invalidateSubscriptionCache();
    return res;
  },

  /** GET /attempts – the student's history. */
  /** `viewAs`: an admin reading one student's tests (every course, read-only). */
  list: (viewAs?: string): Promise<AttemptListItem[]> => (DEMO_MODE ? demoTests.list() : http.get("/attempts", { viewAs })),
};
