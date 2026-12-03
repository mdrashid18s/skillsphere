import { http } from "./http";

/** One test in the admin's Test logs. */
export interface TestLogAttempt {
  id: string;
  student: { id: string; name: string; email: string; mobile: string | null } | null;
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
  userId: string;
  name: string;
  email: string;
  mobile: string | null;
  courses: string[];
  testsCount: number;
  inProgressCount: number;
  warningsCount: number;
  leftWindowCount: number;
  lastTestAt: string | null;
}

export interface TestLogStudentInfo {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  courses: string[];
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
}

export interface TestLogQuery {
  page?: number;
  userId?: string;
  q?: string;
  status?: string;
  flagged?: boolean;
}

export const testLogService = {
  students: (q: TestLogQuery) =>
    http.page<TestLogStudentSummary>("/admin/test-logs/students", {
      query: { ...q, flagged: q.flagged ? 1 : undefined, perPage: 30 } as Record<string, string | number | undefined>,
    }) as Promise<{
      data: TestLogStudentSummary[];
      meta: { page: number; perPage: number; total: number; stats: TestLogStats };
    }>,
  list: (q: TestLogQuery) =>
    http.page<TestLogAttempt>("/admin/test-logs", {
      query: { ...q, flagged: q.flagged ? 1 : undefined, perPage: 30 } as Record<string, string | number | undefined>,
    }) as Promise<{
      data: TestLogAttempt[];
      meta: { page: number; perPage: number; total: number; stats: TestLogStats; student?: TestLogStudentInfo | null };
    }>,
  show: (attemptId: string): Promise<{ attempt: TestLogAttempt; events: TestLogEvent[] }> =>
    http.get(`/admin/test-logs/${encodeURIComponent(attemptId)}`),
};
