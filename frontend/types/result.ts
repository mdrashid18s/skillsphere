import type { SelectionLabels } from "./catalog";
import type { Difficulty, OptionKey } from "./test";

export interface TopicPerformance {
  topic: string;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracy: number; // 0..100
}

export interface DifficultyPerformance {
  difficulty: Difficulty;
  correct: number;
  total: number;
}

export interface TestResult {
  attemptId: string;
  title: string;
  labels: SelectionLabels;
  status: "submitted" | "auto_submitted";
  /** Why it was auto-submitted; null when the student submitted. */
  submitReason?: "time_up" | "left_window" | null;
  score: number;
  maxScore: number;
  correct: number;
  /** Multiple-correct answers that were partly right (some right options, none wrong); counted in incorrect too. */
  partial?: number;
  incorrect: number;
  unattempted: number;
  /** The test's marking and the marks each group earned (fromWrong is 0 or below). */
  marks?: { perQuestion: number; negative: number; fromCorrect: number; fromWrong: number; fromPartial: number };
  accuracy: number; // correct / attempted * 100
  timeTakenSeconds: number;
  durationSeconds: number;
  skillScore: number; // 0..1000
  skillScoreDelta: number | null;
  percentile: number | null;
  topicPerformance: TopicPerformance[];
  difficultyPerformance: DifficultyPerformance[];
  /** Cumulative accuracy after each block of 10 questions. */
  progression: { label: string; accuracy: number }[];
  strengths: string[];
  improvements: string[];
  submittedAt: string;
}

/** Available ONLY after submission (GET /results/{id}/review). */
export interface ReviewedQuestion {
  id: string;
  number: number;
  text: string;
  /** Diagram / photo shown with the question. */
  imageUrl?: string | null;
  /** The student already reported this question. */
  reported?: boolean;
  /** Rich text from the question editor (cleaned on the server). */
  textHtml?: string | null;
  textHi?: string | null;
  options: { key: OptionKey; text: string; html?: string | null; textHi?: string | null; imageUrl?: string | null }[];
  /** "single_correct" | "multiple_correct". */
  type?: string;
  /** More than one option is correct. */
  multiple?: boolean;
  /** "B", or every ticked option of a multiple-correct question ("AC"). */
  selected: string | null;
  /** "B", or every correct option of a multiple-correct question ("AC"). */
  correctOption: string;
  /** Marks this answer earned (partial or minus too); null = not answered or an older result. */
  score?: number | null;
  explanation: string;
  explanationHtml?: string | null;
  explanationHi?: string | null;
  topic: string;
  difficulty: Difficulty;
  marks: number;
  timeSpent: number;
}
