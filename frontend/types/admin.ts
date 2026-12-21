import type { AccessMap, Action, Section } from "@/utils/rbac";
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
  /** Rich text from the full-page editor (cleaned on the server); null for questions written as plain text. */
  textHtml?: string | null;
  /** Diagram / photo (uploaded separately). */
  imageUrl?: string | null;
  /** Open reports from students. */
  openReports?: number;
  /** 2 to 6 options, keyed A, B, C… (only the letters the question has). */
  options: Partial<Record<OptionKey, string>>;
  /** Image of each answer option (null when it has none). */
  optionImages?: Partial<Record<OptionKey, string | null>>;
  optionsHtml?: Partial<Record<OptionKey, string | null>>;
  /** Question type key: "single_correct" | "multiple_correct" (Settings → Question Types). */
  type?: string;
  /** More than one option is correct. */
  multiple?: boolean;
  /** "B", or every correct option of a multiple-correct question ("AC"). */
  correctOption: string;
  explanation: string;
  explanationHtml?: string | null;
  marks: number;
  status: QuestionStatus;
  /** Review before publishing (from the real API). */
  review?: QuestionReviewInfo;
  /** practice | ncert | mock (exam-pattern) | pyq */
  source?: QuestionSource;
  year?: number | null;
  /** Hindi medium (optional). */
  textHi?: string | null;
  optionsHi?: Partial<Record<OptionKey, string | null>>;
  explanationHi?: string | null;
  stats: { attempts: number; correctRate: number };
  /**
   * Used in a test: in a test paper, or given to a student in a test. locked = used, so a reviewer can't
   * edit or delete it. Only sent where the list loads it (the review desk), otherwise null.
   */
  usage?: { papers: number; attempts: number; locked: boolean } | null;
  updatedAt: string;
}

export type AdminQuestionInput = Omit<AdminQuestion, "id" | "stats" | "updatedAt" | "imageUrl" | "openReports" | "optionImages" | "review">;

/**
 * draft: being written · review: waiting for a reviewer · rejected: not published (see review.note) ·
 * active: published, in tests · retired: taken out of tests (Inactive).
 */
export type QuestionStatus = "draft" | "review" | "rejected" | "active" | "retired";

export interface QuestionReviewInfo {
  /** false = a reviewer published it and it is unchanged since (it can be switched back on directly). */
  needed: boolean;
  /** Why the reviewer did not publish it. */
  note: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  /** The reviewer a waiting question was given to (each goes to one reviewer only). */
  assignedTo?: string | null;
  author: string | null;
}

export interface ReviewSummary {
  pending: number;
  rejected: number;
  publishedToday: number;
}

export type ReviewLogAction = "published" | "rejected" | "edited" | "deleted";

/** A rich field (question, option, explanation): the plain text and the editor's HTML (pictures, maths). */
export type ReviewLogValue = string | { text: string; html: string | null } | null;

/** One changed field: its value before and after (deleted: the question as it was, after is null). */
export interface ReviewLogChange {
  field: string;
  label: string;
  before: ReviewLogValue;
  after: ReviewLogValue;
}

/** Admin → Logs → Reviewer Log: one thing a reviewer did. */
export interface ReviewLogEntry {
  id: string;
  action: ReviewLogAction;
  /** Not published: the reason. Published: the reviewer's optional note. */
  reason: string | null;
  /** null for older entries, from before the log kept the details. */
  changes: ReviewLogChange[] | null;
  createdAt: string;
  reviewer: { id: string; name: string; role: string } | null;
  question: { id: string; text: string; course: string | null; subject: string | null; topic: string | null; status: string; deleted: boolean } | null;
}

export interface ReviewLogPage {
  data: ReviewLogEntry[];
  meta: { page: number; perPage: number; total: number; counts: Partial<Record<ReviewLogAction, number>>; reviewers: { id: string; name: string }[] };
}

export interface ReviewDecisions {
  published: number;
  rejected: number;
}

/** GET /admin/review/dashboard */
/** One day of the review chart: questions received for review, published and sent back. */
export interface ReviewDay {
  date: string;
  sent: number;
  published: number;
  rejected: number;
}

export interface ReviewDashboard {
  /** pending / oldestWaitingAt: the signed-in reviewer's own share (the super admin: all); inReview: the whole bank. */
  totals: { pending: number; inReview?: number; sentToday: number; sentThisWeek: number; published: number; rejected: number; drafts: number; oldestWaitingAt: string | null };
  /** All reviewers' decisions. */
  decisions: { today: ReviewDecisions; week: ReviewDecisions };
  /** The signed-in reviewer's own decisions. */
  mine: { today: ReviewDecisions; week: ReviewDecisions; all: ReviewDecisions };
  /** The last 14 days, oldest first: sent for review, published, not published. */
  /** The last 30 days up to today (see adminService.reviewDaily for any other range). */
  daily: ReviewDay[];
  /** The first year with review activity: the chart's date filter starts here. */
  firstYear: number;
  waitingBySubject: { subjectId: string; subject: string; course: string | null; count: number; oldest: string | null }[];
  /** The latest questions sent back, with the reason. */
  problems: { id: string; text: string; course: string | null; subject: string | null; topic: string | null; reason: string | null; author: string | null; reviewedBy: string | null; reviewedAt: string | null }[];
}

/** A team member (GET /admin/staff). */
export interface StaffMember {
  id: string;
  name: string;
  email: string;
  mobile: string;
  /** "super_admin", "reviewer", "content_manager" or the key of a role the super admin added. */
  role: string;
  roleName: string;
  status: "active" | "suspended";
  /** Admin sections and the actions allowed in each. */
  access: AccessMap;
  /** Chosen by the super admin (otherwise the role's defaults). */
  customised: boolean;
  reviewed: number;
  written: number;
  createdAt: string | null;
}

/** A team role: built in (Reviewer, Content manager) or added by the super admin. */
export interface StaffRoleItem {
  value: string;
  name: string;
  description: string | null;
  system: boolean;
  /** What a new member of this role starts with. */
  access: AccessMap;
  members: number;
}

/** Team → Add / Edit member: the sections (sidebar order) with the actions each allows, and each role's starting access. */
export interface StaffMeta {
  actions: Action[];
  sections: { key: Section; group: string; label: string; description: string; actions: Action[] }[];
  roles: StaffRoleItem[];
}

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

/** How a multiple-correct answer is marked (Settings → Question Types). Single correct is always "standard". */
export type MarkingScheme = "standard" | "partial" | "all_or_nothing" | "all_or_nothing_no_negative";

/** GET /admin/question-types: the kinds of question. */
export interface QuestionTypeItem {
  /** "single_correct" | "multiple_correct" */
  value: string;
  name: string;
  shortName: string;
  description: string | null;
  /** How many of the question's options may be correct. */
  minCorrect: number;
  maxCorrect: number;
  multiple: boolean;
  markingScheme: MarkingScheme;
  /** Switched off: no new questions of this type (existing ones still work). */
  active: boolean;
  /** Questions of this type in the bank. */
  questions?: number;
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
  /** 2 to 6 options, A, B, C… in order with no gaps. Only the letters sent are kept; the rest are removed. */
  options: Partial<Record<OptionKey, string>>;
  /** The options are images: their text is optional (the images are uploaded right after saving). */
  optionImages?: boolean;
  /** Rich text from the full-page editor. When sent, the server fills text / options / explanation from it. */
  textHtml?: string | null;
  optionsHtml?: Partial<Record<OptionKey, string | null>>;
  explanationHtml?: string | null;
  /** Question type key (default single_correct). */
  type?: string;
  /** "B", or every correct option of a multiple-correct question, sorted ("AC"). */
  correctOption: string;
  explanation: string;
  marks: number;
  /** Saved as a draft or sent for review; only a reviewer publishes. */
  status: "draft" | "review";
  source?: QuestionSource;
  year?: number | null;
  /** Hindi medium (optional). */
  textHi?: string | null;
  optionsHi?: Partial<Record<OptionKey, string | null>>;
  explanationHi?: string | null;
}

export interface AdminStudent {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ code?: string;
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

/** A class or exam with the students studying it (each student under the course their portal shows). */
export interface AdminCourse {
  category: "class" | "entrance" | "none";
  id: string;
  name: string;
  students: {
    id: string;
    code?: string;
    name: string;
    email: string;
    mobile: string | null;
    testsTaken: number;
    /** Average marks % over the student's tests (null before the first test). */
    overallPercent: number | null;
    lastActiveAt: string;
    status: "active" | "suspended";
  }[];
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

/** GET /admin/overview: the live part of the super admin dashboard. Revenue is in rupees. */
export interface AdminOverview {
  today: { newStudents: number; testsTaken: number; revenue: number; activeStudents: number };
  yesterday: { newStudents: number; testsTaken: number; revenue: number };
  attention: { pendingPayments: number; openQueries: number; newInquiries: number; flaggedTests: number };
  /** Courses with the most recent tests: students who took tests, tests taken, average marks. */
  courseResults: { category: "class" | "entrance"; id: string; name: string; students: number; tests: number; avgPercent: number | null; lastTestAt: string }[];
  /** The latest student queries (tickets) and website inquiries (Contact us), newest first. */
  recentMessages: { kind: "query" | "inquiry"; id: string; name: string; title: string; preview: string | null; status: string; at: string }[];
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
  userId?: string;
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
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ userCode?: string;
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
  reason: "wrong_answer" | "wrong_options" | "typo" | "unclear" | "image" | "other";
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

/** One problem found in a bulk-import file. question is null for a problem with the whole file. */
export interface ImportIssue {
  question: number | null;
  location: string;
  field: string;
  message: string;
  fix: string;
}

/** POST /admin/questions/import/check — the whole file read and checked; nothing saved. */
export interface ImportReport {
  format: "csv" | "docx" | null;
  fileName: string;
  fileSize: number;
  checksum: string;
  ok: boolean;
  total: number;
  valid: number;
  invalid: number;
  errors: ImportIssue[];
  warnings: string[];
  summary: {
    types: { name: string; count: number }[];
    difficulty: Record<"easy" | "medium" | "hard", number>;
    courses: { name: string; count: number }[];
    subjects: { name: string; count: number }[];
    images: number;
    formulas: number;
  };
  preview: { number: number; label: string; text: string; course: string; subject: string; topic: string; difficulty: string; answer: string | null; images: number; valid: boolean }[];
}

export type QuestionSource = "practice" | "ncert" | "mock" | "pyq";
