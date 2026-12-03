import type { SelectionLabels, TestSelection } from "./catalog";

export type Difficulty = "easy" | "medium" | "hard";
export type OptionKey = "A" | "B" | "C" | "D";

/**
 * Question as delivered DURING an attempt.
 * Deliberately has no `correctOption` / `explanation` – the API never sends them before submission.
 */
export interface AttemptQuestion {
  id: string;
  number: number;
  text: string;
  /** Hindi-medium text, when the question has one. */
  textHi?: string | null;
  /** Diagram / photo shown with the question. */
  imageUrl?: string | null;
  /** imageUrl: the option is (or includes) an image. */
  options: { key: OptionKey; text: string; textHi?: string | null; imageUrl?: string | null }[];
  marks: number;
  topic: string;
  difficulty: Difficulty;
}

export type QuestionStatus = "not_visited" | "unanswered" | "answered" | "marked" | "answered_marked";

export interface AnswerState {
  questionId: string;
  selected: OptionKey | null;
  markedForReview: boolean;
  visited: boolean;
  /** Seconds spent on the question (client-measured, informational only). */
  timeSpent: number;
}

export type AttemptStatus = "in_progress" | "submitted" | "auto_submitted" | "expired";

export interface TestAttempt {
  id: string;
  title: string;
  selection: TestSelection;
  labels: SelectionLabels;
  status: AttemptStatus;
  totalQuestions: number;
  durationMinutes: number;
  /** ISO timestamps issued by the SERVER. The client only displays them. */
  startedAt: string;
  expiresAt: string;
  /** Server clock at the moment of the response – used to compute clock skew. */
  serverNow: string;
  /** Times the student left the test window (tab/app switch, full screen exit). */
  focusLosses?: number;
  /** Screen lock for this test's course (set by the super admin). */
  integrity?: { screenLock: boolean; maxWarnings: number };
  /** The test is running on another device of this account; answers from here are refused. */
  otherDevice?: boolean;
  /** What paid for this test and what is left: a free test or one test of a package. */
  access?: TestAccess;
  questions: AttemptQuestion[];
  answers: AnswerState[];
}

export interface StartTestPayload extends TestSelection {}

export interface SaveAnswerPayload {
  questionId: string;
  selected: OptionKey | null;
  markedForReview: boolean;
  timeSpent: number;
  /** When the answer was chosen, on the server's clock. Lets answers made offline count if they reach the server after time is up. */
  answeredAt?: string;
}

export interface SaveAnswerResponse {
  savedAt: string;
  serverNow: string;
  /** If the server decided the attempt is over, the client must stop. */
  status: AttemptStatus;
}

export interface TestSummaryConfig {
  totalQuestions: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  /** Old full mock test (no longer offered). */
  mockQuestions?: number;
  mockMinutes?: number;
  /** Practice test length (set by the super admin). */
  practiceQuestions?: number;
  practiceMinutes?: number;
  /** Screen lock: full screen + tab check during the test. */
  screenLock?: boolean;
  /** Warnings before leaving the test screen submits the test (0 = at once). */
  maxWarnings?: number;
}

/** A course's own rules; a missing field uses the global rule. */
export type CourseRuleOverride = Partial<{
  totalQuestions: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarks: number;
  mockQuestions: number;
  mockMinutes: number;
  practiceQuestions: number;
  practiceMinutes: number;
  screenLock: boolean;
  maxWarnings: number;
}>;

export interface CourseTestRules {
  type: "class" | "exam";
  id: string;
  name: string;
  override: CourseRuleOverride | null;
}

/** Everything the super admin controls on the Test settings page. */
export interface AdminTestRules extends TestSummaryConfig {
  mockQuestions: number;
  mockMinutes: number;
  practiceQuestions: number;
  practiceMinutes: number;
  screenLock: boolean;
  maxWarnings: number;
  courses: CourseTestRules[];
}

export interface AttemptListItem {
  id: string;
  title: string;
  subject: string;
  category: "class" | "entrance";
  mode?: "topic" | "practice" | "mock" | "pattern" | "paper";
  status: AttemptStatus;
  score: number;
  maxScore: number;
  percent?: number;
  accuracy: number;
  submittedAt: string | null;
  startedAt: string;
  durationSeconds: number;
}

export interface TestAccess {
  paidWith: "free" | "package";
  freeTestLimit: number;
  freeRemaining: number;
  packageName: string | null;
  packageTestsLeft: number | null;
  packageTestCount: number | null;
}
