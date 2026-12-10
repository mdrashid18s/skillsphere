export type MasteryLevel = "beginner" | "developing" | "proficient" | "advanced" | "expert";

export interface SkillComponentWeights {
  accuracy: number;
  difficulty: number;
  consistency: number;
  speed: number;
}

export interface SubjectSkill {
  subject: string;
  score: number; // 0..1000
  accuracy: number;
  testsTaken: number;
  trend: number; // change over last 30 days
}

export interface TopicMastery {
  subject: string;
  topic: string;
  /** With subjectId: the topic's page (/dashboard/performance/subjects/{subjectId}/topics/{topicId}). */
  topicId?: string;
  subjectId?: string;
  mastery: number; // 0..100
  level: MasteryLevel;
  questionsAttempted: number;
}

export interface SkillHistoryPoint {
  testNumber?: number;
  date: string; // ISO date
  /** Dashboard: the overall percentage after this test (0–100). */
  score: number;
  /** This test's own marks %. */
  testPercent?: number;
  /** Change in points from the previous test. */
  delta?: number;
  accuracy?: number;
  subject?: string;
  /** The other students' average in the same class or exam at that time (null if none). */
  classAverage?: number | null;
}

export interface SkillScoreOverview {
  overall: number; // 0..1000
  level: MasteryLevel;
  growthPercentage?: number;
  accuracy: number;
  consistency: number; // 0..100
  speed: number; // 0..100
  weights: SkillComponentWeights;
  subjects: SubjectSkill[];
  topics: TopicMastery[];
  history: SkillHistoryPoint[];
}
