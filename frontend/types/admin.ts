import type { TestCategory } from "./catalog";
import type { Difficulty, OptionKey } from "./test";

/** Full question record – admin only. */
export interface AdminQuestion {
  id: string;
  category: TestCategory;
  scope: string; // class level or exam short name
  /** Catalog ids (present from the real API; used to preselect the edit form). */
  classId?: string | null;
  examId?: string | null;
  subjectId?: string;
  topicId?: string;
  subtopicId?: string;
  subject: string;
  topic: string;
  subtopic: string;
  difficulty: Difficulty;
  text: string;
  /** Diagram / photo (uploaded separately). */
  imageUrl?: string | null;
  /** Open reports from students. */
  openReports?: number;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation: string;
  marks: number;
  status: "active" | "draft" | "retired";
  /** practice | ncert | mock (exam-pattern) */
  source?: QuestionSource;
  /** Hindi medium (optional). */
  textHi?: string | null;
  optionsHi?: Partial<Record<OptionKey, string | null>>;
  explanationHi?: string | null;
  stats: { attempts: number; correctRate: number };
  updatedAt: string;
}

export type AdminQuestionInput = Omit<AdminQuestion, "id" | "stats" | "updatedAt" | "imageUrl" | "openReports">;

/* ------------------------------------------------------------ catalog management */

export type CatalogType = "classes" | "boards" | "exams" | "subjects" | "topics" | "subtopics";

export interface AdminClass {
  id: string;
  level: number;
  name: string;
  isActive: boolean;
  subjectIds: string[];
  questionCount: number;
}

export interface AdminBoard {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface AdminExam {
  id: string;
  name: string;
  shortName: string;
  conductedBy: string | null;
  description: string | null;
  isActive: boolean;
  subjectIds: string[];
  questionCount: number;
}

export interface AdminSubtopic {
  id: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  sortOrder: number;
  questionCount: number;
}

export interface AdminTopic {
  id: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  sortOrder: number;
  questionCount: number;
  subtopics: AdminSubtopic[];
}

export type SubjectIcon = "atom" | "flask" | "sigma" | "dna" | "microscope" | "book";

/** A subject belongs to ONE class or ONE entrance exam and owns its topics → subtopics. */
export interface AdminSubject {
  id: string;
  name: string;
  icon: SubjectIcon;
  description?: string | null;
  isActive?: boolean;
  displayOrder?: number;
  category?: "class" | "entrance";
  classId?: string | null;
  examId?: string | null;
  /** "Class 11" or "NEET". */
  ownerName?: string | null;
  questionCount: number;
  topics: AdminTopic[];
}

/** GET /admin/catalog */
export interface AdminCatalog {
  classes: AdminClass[];
  boards: AdminBoard[];
  exams: AdminExam[];
  subjects: AdminSubject[];
}

/** Payloads for POST/PUT /admin/catalog/{type} */
export interface CatalogPayloads {
  classes: { name: string; level: number; isActive: boolean };
  boards: { name: string; description: string | null; isActive: boolean };
  exams: { name: string; shortName: string; conductedBy: string | null; description: string | null; isActive: boolean };
  /** category + classId/examId only when creating: the owner can't change later. */
  subjects: { name: string; icon: SubjectIcon; description?: string | null; isActive?: boolean; category?: "class" | "entrance"; classId?: string | null; examId?: string | null };
  topics: { name: string; subjectId?: string };
  subtopics: { name: string; topicId?: string };
}

/** Payload for POST/PUT /admin/questions (real API uses ids). */
export interface QuestionPayload {
  category: "class" | "entrance";
  classId: string | null;
  examId: string | null;
  subjectId: string;
  topicId: string;
  subtopicId: string;
  difficulty: "easy" | "medium" | "hard";
  text: string;
  options: Record<"A" | "B" | "C" | "D", string>;
  correctOption: "A" | "B" | "C" | "D";
  explanation: string;
  marks: number;
  status: "active" | "draft" | "retired";
  source?: QuestionSource;
  year?: number | null;
  /** Hindi medium (optional). */
  textHi?: string | null;
  optionsHi?: Partial<Record<"A" | "B" | "C" | "D", string | null>>;
  explanationHi?: string | null;
}

export interface AdminStudent {
  id: string;
  name: string;
  email: string;
  mobile: string;
  verified: boolean;
  testsTaken: number;
  skillScore: number;
  lastActiveAt: string;
  status: "active" | "suspended";
  /** Tests started so far (each start uses a free test). */
  testsStarted?: number;
  /** Track the free tests cover (track of the first test); null before any test. */
  freeTrack?: "class" | "entrance" | null;
  freeTestsLeft?: number;
  /** Active exam/class plans. */
  plans?: { planName: string; testsLeft: number | null; endsAt: string | null }[];
  /** Plans requested and waiting for approval. */
  pendingPlans?: string[];
}

export interface PlatformAnalytics {
  totals: { students: number; questions: number; attempts: number; avgAccuracy: number; activeSubscribers?: number; pendingRequests?: number };
  attemptsByDay: { date: string; attempts: number }[];
  subjectAccuracy: { subject: string; accuracy: number }[];
  difficultyMix: Record<Difficulty, number>;
}

export interface CatalogNode {
  id: string;
  name: string;
  type: "class" | "exam" | "board" | "subject" | "topic" | "subtopic";
  children?: CatalogNode[];
  questionCount?: number;
}

export interface AdminResultRow {
  attemptId: string;
  student: string;
  email?: string;
  title: string;
  score: number;
  maxScore: number;
  accuracy: number;
  status: "submitted" | "auto_submitted";
  /** Times the student left the test window. */
  focusLosses?: number;
  /** Answers synced after the deadline (chosen in time while offline). */
  lateAnswers?: number;
  submitReason?: "time_up" | "left_window" | null;
  submittedAt: string;
}

export interface QuestionReportItem {
  id: string;
  questionId: string;
  questionText: string | null;
  scope: string | null;
  subject: string | null;
  studentName: string | null;
  reason: "wrong_answer" | "typo" | "unclear" | "other";
  message: string | null;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
  resolvedAt: string | null;
}

export interface RevenueReport {
  totals: {
    allTime: number;
    thisMonth: number;
    last30Days: number;
    packagesSold: number;
    online: number;
    manual: number;
    pendingCount: number;
    pendingAmount: number;
    refunded?: number;
    refundCount?: number;
    byTrack: { class: number; entrance: number };
  };
  byMonth: { month: string; label: string; amount: number; count: number }[];
  byPlan: { plan: string; category: "class" | "entrance"; count: number; amount: number }[];
}

export interface BulkImportRow {
  line: number;
  data: Partial<AdminQuestionInput>;
  errors: string[];
}

export type QuestionSource = "practice" | "ncert" | "mock";
