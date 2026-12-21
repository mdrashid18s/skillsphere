import type { AttemptListItem, AttemptQuestion, TestAttempt } from "@/types/test";
import type { Plan } from "@/types/subscription";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";

export type ManagedTestStatus = "draft" | "published" | "unpublished";
export type ManagedTestAccessType = "free" | "paid";
export type ManagedTestLevel = "easy" | "medium" | "hard";
export type StudentTestStatus = "available" | "in_progress" | "completed" | "locked" | "expired" | "upcoming";

export interface ManagedTestSummary {
  id: string;
  title: string;
  description: string | null;
  status: ManagedTestStatus;
  accessType: ManagedTestAccessType;
  level: ManagedTestLevel;
  category: "class" | "entrance" | "all";
  classId: string | null;
  examId: string | null;
  courseName: string;
  subjectIds: string[];
  topicIds: string[];
  subjects: string[];
  totalQuestions: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  maxMarks: number;
  maxAttempts: number | null;
  availableFrom: string | null;
  availableUntil: string | null;
  publishedAt: string | null;
  createdBy: string | null;
  plans: { id: string; name: string; price: number }[];
  attemptsCount: number;
  submittedCount: number;
  avgScore: number | null;
  avgAccuracy: number | null;
}

export interface ManagedTestQuestionItem {
  id: string;
  position: number;
  marks: number;
  text: string;
  /** Rich text from the question editor and the question's own picture. */
  textHtml?: string | null;
  imageUrl?: string | null;
  textHi?: string | null;
  difficulty: ManagedTestLevel;
  subject?: string | null;
  subjectId: string;
  topic?: string | null;
  topicId: string;
  correctLabel: string;
  multiple?: boolean;
  options: { label: string; text: string; html?: string | null; imageUrl?: string | null; isCorrect: boolean }[];
}

export interface ManagedTestParticipation {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ studentCode?: string;
  attemptId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  status: AttemptListItem["status"];
  accessUsed: string;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  maxScore: number;
  correct: number | null;
  incorrect: number | null;
  unattempted: number | null;
  accuracy: number | null;
  timeTakenSeconds: number | null;
}

export interface TestWiseLeaderboardRow {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ userCode?: string;
  userId?: number | string;
  rank: number;
  attemptId: string;
  name: string;
  avatarUrl: string | null;
  city: string | null;
  score: number;
  maxScore: number;
  percentage: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracy: number;
  timeTakenSeconds: number;
  submittedAt: string | null;
  accessUsed: "free" | "plan";
  isMe: boolean;
}

export interface TestWiseLeaderboard {
  test: {
    id: string;
    title: string;
    level: ManagedTestLevel;
    accessType: ManagedTestAccessType;
    totalQuestions: number;
    maxScore: number;
  };
  participants: number;
  me: TestWiseLeaderboardRow | null;
  rows: TestWiseLeaderboardRow[];
}

export interface ManagedTestDetail {
  test: ManagedTestSummary & { hasAttempts?: boolean };
  questions: ManagedTestQuestionItem[];
  stats: {
    totalAttempts: number;
    submittedCount: number;
    inProgressCount: number;
    uniqueStudents: number;
    avgScore: number;
    maxScore: number;
    avgPercent: number;
    highestScore: number;
    lowestScore: number;
    avgAccuracy: number;
  };
  participation: ManagedTestParticipation[];
  leaderboard: TestWiseLeaderboard;
}

export interface ManagedTestMeta {
  classes: { id: string; name: string; level: number }[];
  exams: { id: string; name: string }[];
  subjects: { id: string; name: string; classId: string | null; examId: string | null }[];
  topics: { id: string; subjectId: string; name: string }[];
  plans: Plan[];
}

export interface ManagedTestPayload {
  title: string;
  description?: string | null;
  class_id?: number | string | null;
  entrance_exam_id?: number | string | null;
  subject_ids?: number[];
  topic_ids?: number[];
  level: ManagedTestLevel;
  access_type: ManagedTestAccessType;
  max_attempts?: number | null;
  total_questions?: number;
  duration_minutes: number;
  marks_per_question: number;
  negative_marks: number;
  available_from?: string | null;
  available_until?: string | null;
  question_ids?: (number | string)[];
  plan_ids?: number[];
}

export interface PublishedTestItem {
  id: string;
  title: string;
  description: string | null;
  /** Screen lock of the test's course (full screen + tab check, warnings before auto-submit). */
  integrity?: { screenLock: boolean; maxWarnings: number };
  accessType: ManagedTestAccessType;
  level: ManagedTestLevel;
  courseName: string;
  subjects: string[];
  totalQuestions: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  maxMarks: number;
  maxAttempts: number | null;
  attemptsUsed: number;
  attemptsLeft: number | null;
  availableFrom: string | null;
  availableUntil: string | null;
  studentStatus: StudentTestStatus;
  activeAttemptId: string | null;
  latestAttemptId: string | null;
  bestScore: number | null;
  bestPercent: number | null;
  completedCount: number;
  requiredPlans: { id: string; name: string; price: number }[];
  activePlanName: string | null;
}

export interface PublishedTestsCatalog {
  freeTests: PublishedTestItem[];
  paidTests: PublishedTestItem[];
  suggestedPlans: Plan[];
  summary: {
    freeTotal: number;
    freeAvailable: number;
    freeCompleted: number;
    paidTotal: number;
    paidUnlocked: number;
    paidLocked: number;
    paidExpired: number;
  };
}

/** The test screen exactly as students get it, for the admin's Preview (no answers, no attempt). */
export interface ManagedTestPreview {
  test: {
    id: string;
    title: string;
    status: ManagedTestStatus;
    labels: Record<string, string>;
    totalQuestions: number;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeMarks: number;
    integrity: { screenLock: boolean; maxWarnings: number };
  };
  questions: AttemptQuestion[];
}

export const managedTestService = {
  // Admin endpoints
  list: (q?: { status?: string; access_type?: string; level?: string; search?: string }): Promise<ManagedTestSummary[]> =>
    http.get("/admin/managed-tests", { query: q }),
  meta: (): Promise<ManagedTestMeta> => http.get("/admin/managed-tests/meta"),
  get: (id: string): Promise<ManagedTestDetail> => http.get(`/admin/managed-tests/${id}`),
  preview: (id: string): Promise<ManagedTestPreview> => http.get(`/admin/managed-tests/${id}/preview`),
  create: (payload: ManagedTestPayload): Promise<ManagedTestDetail> => http.post("/admin/managed-tests", payload),
  update: (id: string, payload: Partial<ManagedTestPayload>): Promise<ManagedTestDetail> => http.put(`/admin/managed-tests/${id}`, payload),
  publish: (id: string): Promise<ManagedTestDetail> => http.post(`/admin/managed-tests/${id}/publish`),
  unpublish: (id: string): Promise<ManagedTestDetail> => http.post(`/admin/managed-tests/${id}/unpublish`),
  remove: (id: string): Promise<void> => http.delete(`/admin/managed-tests/${id}`),

  // Student endpoints
  catalog: (): Promise<PublishedTestsCatalog> =>
    DEMO_MODE
      ? Promise.resolve({
          freeTests: [],
          paidTests: [],
          suggestedPlans: [],
          summary: { freeTotal: 0, freeAvailable: 0, freeCompleted: 0, paidTotal: 0, paidUnlocked: 0, paidLocked: 0, paidExpired: 0 },
        })
      : http.get("/published-tests"),
  getForStudent: (id: string): Promise<PublishedTestItem> => http.get(`/published-tests/${id}`),
  startForStudent: (id: string): Promise<TestAttempt> => http.post(`/published-tests/${id}/start`),
  leaderboardForStudent: (id: string): Promise<TestWiseLeaderboard> => http.get(`/published-tests/${id}/leaderboard`),
};
