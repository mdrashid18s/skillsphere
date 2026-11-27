import type { SelectionLabels } from "./catalog";
import type { Difficulty, OptionKey } from "./test";

export interface TopicPerformance {
  topic: string;
  subtopic?: string;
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
  incorrect: number;
  unattempted: number;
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
  textHi?: string | null;
  options: { key: OptionKey; text: string; textHi?: string | null }[];
  selected: OptionKey | null;
  correctOption: OptionKey;
  explanation: string;
  explanationHi?: string | null;
  topic: string;
  subtopic: string;
  difficulty: Difficulty;
  marks: number;
  timeSpent: number;
}
