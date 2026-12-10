import type { DashboardSummary } from "@/types/dashboard";
import type { SkillScoreOverview } from "@/types/skill";
import type { ReviewedQuestion } from "@/types/result";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoInsights } from "./demo/api";

export const insightsService = {
  /** GET /dashboard */
  dashboard: (): Promise<DashboardSummary> => (DEMO_MODE ? demoInsights.dashboard() : http.get("/dashboard")),
  /** GET /skill-score */
  skill: (): Promise<SkillScoreOverview> => (DEMO_MODE ? demoInsights.skill() : http.get("/skill-score")),
  /** GET /progress — the Performance page. Needs the live backend (empty in demo mode). */
  progress: (): Promise<Progress> => (DEMO_MODE ? Promise.resolve(EMPTY_PROGRESS) : http.get("/progress")),
  /** GET /progress/subjects/{id} — one subject's topics by band, against the class average. */
  progressSubject: (subjectId: string): Promise<SubjectProgress> => http.get(`/progress/subjects/${encodeURIComponent(subjectId)}`),
  /** GET /progress/topics/{id}/mistakes — one topic's wrong and unanswered questions from all the student's tests. */
  topicMistakes: (topicId: string): Promise<TopicMistakes> => http.get(`/progress/topics/${encodeURIComponent(topicId)}/mistakes`),
  /** GET /results/{id}/compare — one test against everyone who sat it. */
  compare: (attemptId: string): Promise<TestCompare> => http.get(`/results/${encodeURIComponent(attemptId)}/compare`),
};

export interface CompareSection {
  id: string;
  name: string;
  correct: number;
  total: number;
  score: number;
}

export interface TestCompare {
  attemptId: string;
  title: string;
  subject: string;
  /** The student's score, % of the maximum. */
  score: number;
  correct: number;
  questions: number;
  peers: { count: number; lowest: number; average: number; highest: number };
  /** Students per band: 0–20, 20–40, 40–60, 60–80, 80–100 %. */
  distribution: { label: string; count: number }[];
  myBand: number;
  rank: { position: number; of: number };
  /** Sections (topics) with mistakes, weakest first. */
  focus: CompareSection[];
  /** Sections with right answers, strongest first. */
  strongest: CompareSection[];
  /** Wrong or blank questions. */
  missed: number;
  /** Every topic in the test, weakest first, with the other students' accuracy on these questions and the matching target. */
  topics: CompareTopic[];
  /** Per question (in paper order): how the other students who answered it did. */
  questionStats: { id: string; cohort: QuestionCohort | null }[];
}

export interface CompareTopic extends CompareSection {
  /** Other students' accuracy on this test's questions of the topic, 0–100 (null when nobody else answered). */
  cohort: number | null;
  /** Questions right expected from the cohort's accuracy (null when no cohort). */
  target: number | null;
}

/** Share of the other students who got a question right / wrong / left it blank (each 0–100). */
export interface QuestionCohort {
  right: number;
  wrong: number;
  blank: number;
  count: number;
}

/** A wrong or unanswered question of a topic, from one of the student's tests. */
export interface TopicMistake extends ReviewedQuestion {
  status: "correct" | "wrong" | "unanswered";
  attemptId: string;
  testTitle: string;
  date: string | null;
}

export interface TopicMistakes {
  topic: { id: string; name: string };
  subject: { id: string; name: string };
  /** Every question of the topic in the student's submitted tests. */
  counts: { tests: number; total: number; correct: number; wrong: number; unanswered: number };
  /** Every question (correct, wrong and unanswered), newest test first. */
  questions: TopicMistake[];
}

export interface SubjectTopic {
  id: string;
  name: string;
  /** The student's accuracy in this topic, 0–100. */
  score: number;
  band: ProgressBand;
  tests: number;
  questions: number;
  /** Other students' accuracy in the same topic (null when nobody else answered it). */
  classAverage: number | null;
}

export interface SubjectProgress {
  subject: { id: string; name: string };
  average: number | null;
  band: ProgressBand | null;
  tests: number;
  /** Questions answered, out of questionsTotal (every question of the subject in the submitted tests). */
  questions: number;
  questionsTotal?: number;
  topics: SubjectTopic[];
}

/** proficient (80+), progressing (60–79) or attention (below 60). */
export type ProgressBand = "proficient" | "progressing" | "attention";

export interface ProgressTest {
  id: string;
  title: string;
  subject: string;
  subjectId: string;
  mode: "topic" | "practice" | "mock" | "pattern" | "paper";
  date: string | null;
  /** Score as a percentage of the maximum. */
  score: number;
  /** Other students' average on the same test (null when nobody else took it). */
  classAverage: number | null;
}

export interface ProgressSubject {
  id: string;
  name: string;
  score: number;
  band: ProgressBand;
  tests: number;
  points: { date: string | null; score: number }[];
  topicsProficient: number;
  topicsToLookAt: number;
}

export interface Progress {
  /** profileCourse: set when the profile's course has no tests yet and this course (where the tests are) is shown instead. */
  course: { category: "class" | "entrance"; id: string; name: string | null; profileCourse?: string | null } | null;
  overall: { score: number; band: ProgressBand; tests: number } | null;
  rank: { position: number; of: number } | null;
  completed: number;
  classAverage: number | null;
  best: number | null;
  focus: { subjectId: string; subject: string; score: number; band: ProgressBand; testTitle: string | null; testScore: number | null; testDate: string | null } | null;
  subjects: ProgressSubject[];
  tests: ProgressTest[];
}

const EMPTY_PROGRESS: Progress = { course: null, overall: null, rank: null, completed: 0, classAverage: null, best: null, focus: null, subjects: [], tests: [] };
