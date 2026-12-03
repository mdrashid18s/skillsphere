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
  subject: string;
  topic: string;
  difficulty: Difficulty;
  text: string;
  /** Diagram / photo (uploaded separately). */
  imageUrl?: string | null;
  /** Open reports from students. */
  openReports?: number;
  options: Record<OptionKey, string>;
  /** Image of each answer option (null when it has none). */
  optionImages?: Partial<Record<OptionKey, string | null>>;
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

export type AdminQuestionInput = Omit<AdminQuestion, "id" | "stats" | "updatedAt" | "imageUrl" | "openReports" | "optionImages">;

/* ------------------------------------------------------------ catalog management */

export type CatalogType = "classes" | "boards" | "exams" | "subjects" | "topics";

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

/** A topic: questions and tests are per topic (there are no subtopics). */
export interface AdminTopic {
  id: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  sortOrder: number;
  questionCount: number;
}

export type SubjectIcon = "atom" | "flask" | "sigma" | "dna" | "microscope" | "book";

/** A subject belongs to ONE class or ONE entrance exam and owns its topics. */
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
}

/** Payload for POST/PUT /admin/questions (real API uses ids). */
export interface QuestionPayload {
  category: "class" | "entrance";
  classId: string | null;
  examId: string | null;
  subjectId: string;
  topicId: string;
  difficulty: "easy" | "medium" | "hard";
  text: string;
  options: Record<"A" | "B" | "C" | "D", string>;
  /** The options are images: their text is optional (the images are uploaded right after saving). */
  optionImages?: boolean;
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
  /** Average marks % over the student's tests (null before the first test). */
  overallPercent?: number | null;
  lastActiveAt: string;
  status: "active" | "suspended";
  /** Tests started so far (each start uses a free test). */
  testsStarted?: number;
  /** Track the free tests cover (track of the first test); null before any test. */
  freeTrack?: "class" | "entrance" | null;
  currentClass?: number | null;
  targetExam?: string | null;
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
  questionBreakdown?: {
    active: number;
    inactive: number;
    bilingual: number;
    classCount: number;
    entranceCount: number;
    topSubjects: { subject: string; count: number }[];
  };
}

export interface CatalogNode {
  id: string;
  name: string;
  type: "class" | "exam" | "board" | "subject" | "topic";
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
  correct?: number;
  incorrect?: number;
  unattempted?: number;
  accuracy: number;
  timeTakenSeconds?: number;
  status: "submitted" | "auto_submitted";
  /** Times the student left the test window. */
  focusLosses?: number;
  /** Answers synced after the deadline (chosen in time while offline). */
  lateAnswers?: number;
  submitReason?: "time_up" | "left_window" | null;
  submittedAt: string;
}

export interface AdminCourseRank {
  category: "class" | "entrance";
  courseName: string | null;
  position: number;
  of: number;
  avgPct?: number;
}

export interface AdminResultStudent {
  userId: string;
  name: string;
  email: string;
  mobile: string | null;
  plans: string[];
  courses: string[];
  testsCount?: number;
  rank?: { position: number; of: number; courseName?: string | null; avgPct?: number } | null;
  courseRanks?: AdminCourseRank[];
}

export interface AdminStudentResults {
  student: AdminResultStudent;
  results: AdminResultRow[];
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
