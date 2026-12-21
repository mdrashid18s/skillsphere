import { http } from "./http";

/** One test in the admin's Test logs. */
export interface TestLogAttempt {
  id: string;
  /** `courses` (Class 10, an entrance exam) comes only with one test's page. */
  student: { id: string; code?: string; name: string; email: string; mobile: string | null; courses?: string[] } | null;
  test: { title: string; subject: string | null; mode: string; questions: number; durationMinutes: number };
  status: "in_progress" | "submitted" | "auto_submitted";
  submitReason: "time_up" | "left_window" | null;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  durationSeconds: number;
  warnings: number;
  maxWarnings: number;
  screenLock: boolean;
  flagged?: boolean;
  flaggedReviewedAt?: string | null;
  score: number | null;
  maxScore: number;
  accuracy: number | null;
  counts: {
    events: number;
    tabSwitches: number;
    appSwitches: number;
    fullscreenExits: number;
    awaySeconds: number;
    answerClicks: number;
    moves: number;
    marks: number;
    refreshes: number;
    offline: number;
    copyPaste: number;
  };
}

export interface TestLogStudentSummary {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ userCode?: string;
  userId: string;
  name: string;
  email: string;
  mobile: string | null;
  courses: string[];
  /** Plans in use now (the list shows how many). */
  plans: string[];
  testsCount: number;
  inProgressCount: number;
  warningsCount: number;
  leftWindowCount: number;
  unreviewedFlaggedCount?: number;
  lastTestAt: string | null;
}

export interface TestLogStudentInfo {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ code?: string;
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  courses: string[];
  /** Each plan the student has or took tests on, with how many tests (to pick whose logs to see). */
  plans?: { id: string; name: string; status: string; tests: number }[];
  /** Tests taken free (no plan). */
  freeTests?: number;
}

export interface TestLogEvent {
  id: string;
  type: string;
  source: "client" | "server";
  questionNo: number | null;
  data: Record<string, unknown> | null;
  durationMs: number | null;
  ip: string | null;
  device: string | null;
  at: string;
}

export interface TestLogStats {
  attempts: number;
  inProgress: number;
  withWarnings: number;
  leftWindow: number;
  unreviewedFlagged?: number;
  /** One student's logs only: average and best marks (%) over every matching test. */
  avgPercent?: number | null;
  bestPercent?: number | null;
}

export interface TestLogQuery {
  page?: number;
  userId?: string;
  /** A plan (subscription) id, or "free". */
  plan?: string;
  q?: string;
  status?: string;
  flagged?: boolean;
  unreviewed?: boolean;
  days?: number;
}

export const testLogService = {
  students: (q: TestLogQuery) =>
    http.page<TestLogStudentSummary>("/admin/test-logs/students", {
      query: { ...q, flagged: q.flagged ? 1 : undefined, unreviewed: q.unreviewed ? 1 : undefined, perPage: 30 } as Record<string, string | number | undefined>,
    }) as Promise<{
      data: TestLogStudentSummary[];
      meta: { page: number; perPage: number; total: number; stats: TestLogStats };
    }>,
  list: (q: TestLogQuery) =>
    http.page<TestLogAttempt>("/admin/test-logs", {
      query: { ...q, flagged: q.flagged ? 1 : undefined, unreviewed: q.unreviewed ? 1 : undefined, perPage: 30 } as Record<string, string | number | undefined>,
    }) as Promise<{
      data: TestLogAttempt[];
      meta: { page: number; perPage: number; total: number; stats: TestLogStats; student?: TestLogStudentInfo | null };
    }>,
  show: (attemptId: string): Promise<{ attempt: TestLogAttempt; events: TestLogEvent[] }> =>
    http.get(`/admin/test-logs/${encodeURIComponent(attemptId)}`),
  reviewFlagged: (payload: { attemptId?: string; days?: number } = {}): Promise<{ reviewed: number }> =>
    http.post("/admin/test-logs/review-flagged", payload),
};
