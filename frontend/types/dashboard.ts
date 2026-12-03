import type { AttemptListItem } from "./test";
import type { SkillHistoryPoint, SubjectSkill, TopicMastery } from "./skill";
import type { TestSelection } from "./catalog";

export interface RecommendedTest {
  id: string;
  title: string;
  reason: string;
  subject: string;
  difficultyHint: "Build foundations" | "Level up" | "Challenge";
  selection: TestSelection;
}

export interface DashboardSummary {
  isFirstTime: boolean;
  course?: {
    category: "class" | "entrance";
    id: string;
    name: string;
  } | null;
  skillScore: number;
  skillScoreDelta: number;
  growthPercentage?: number;
  testsCompleted: number;
  averageAccuracy: number;
  /** Average of every test's marks as a % of the maximum (0–100), and how much the last test moved it. */
  overallPercent?: number;
  overallPercentDelta?: number;
  /** Points gained or lost since the first test. */
  overallPercentGrowth?: number;
  /** The highest marks % in a single test, and which test (opens its result). */
  bestTest?: { percent: number; title: string | null; attemptId: string | null; date: string } | null;
  /** Weekly goal: tests completed this week vs target. */
  weeklyGoal: { completed: number; target: number };
  /** Percentage of catalog topics the student has practised at least once. */
  learningProgress: number;
  /** Days in the current practice streak (30-hour rule, Sundays not counted — see /streak). */
  streakDays: number;
  /** Full streak details (same as GET /streak). */
  streak?: import("@/services/streak.service").StreakSummary;
  recentResults: AttemptListItem[];
  subjectPerformance: SubjectSkill[];
  topicMastery: TopicMastery[];
  skillHistory: SkillHistoryPoint[];
  recommended: RecommendedTest[];
}
