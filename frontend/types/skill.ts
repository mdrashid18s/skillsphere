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
  mastery: number; // 0..100
  level: MasteryLevel;
  questionsAttempted: number;
}

export interface SkillHistoryPoint {
  date: string; // ISO date
  score: number;
}

export interface SkillScoreOverview {
  overall: number; // 0..1000
  level: MasteryLevel;
  accuracy: number;
  consistency: number; // 0..100
  speed: number; // 0..100
  weights: SkillComponentWeights;
  subjects: SubjectSkill[];
  topics: TopicMastery[];
  history: SkillHistoryPoint[];
}
