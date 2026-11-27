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
  skillScore: number;
  skillScoreDelta: number;
  growthPercentage?: number;
  testsCompleted: number;
  averageAccuracy: number;
  /** Weekly goal: tests completed this week vs target. */
  weeklyGoal: { completed: number; target: number };
  /** Percentage of catalog topics the student has practised at least once. */
  learningProgress: number;
  streakDays: number;
  recentResults: AttemptListItem[];
  subjectPerformance: SubjectSkill[];
  topicMastery: TopicMastery[];
  skillHistory: SkillHistoryPoint[];
  recommended: RecommendedTest[];
}
