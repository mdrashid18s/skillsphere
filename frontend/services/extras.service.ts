import type { AuthSession } from "@/types/auth";
import type { AccessSummary, CartQuote, CheckoutOrder, Receipt } from "@/types/subscription";
import type { AdminQuestion, QuestionReportItem, RevenueReport } from "@/types/admin";
import type { OptionKey, Difficulty } from "@/types/test";
import { ApiError } from "@/types/api";
import { API_BASE_URL, DEMO_MODE } from "@/utils/config";
import { http, tokenStore } from "./http";
import { invalidateSubscriptionCache } from "./subscription.service";

const demoOnly = <T>(): Promise<T> => Promise.reject(new ApiError(501, { message: "This needs the real backend (set NEXT_PUBLIC_DEMO_MODE=false).", code: "demo_mode" }));

/* ------------------------------------------------------------------ password */

export interface CodeSent {
  email: string;
  resendAvailableIn: number;
  /** Only while email (SMTP) is not set up. */
  demoOtp?: string;
}

export const passwordService = {
  /** Sends a 6-digit reset code (same answer whether or not the email has an account). */
  forgot: (email: string, resend = false): Promise<CodeSent> =>
    DEMO_MODE ? demoOnly() : http.post("/auth/password/forgot", { email, resend }, { timeout: 45000 }),
  reset: (email: string, code: string, password: string): Promise<AuthSession> =>
    DEMO_MODE ? demoOnly() : http.post("/auth/password/reset", { email, code, password }, { timeout: 30000 }),
  change: (currentPassword: string | undefined, password: string): Promise<void> =>
    DEMO_MODE ? demoOnly() : http.put("/auth/password", currentPassword ? { currentPassword, password } : { password }),
};

/* ------------------------------------------------------------------ payment */

export const paymentService = {
  /** A coupon that makes the package free returns { free: true } (already active, nothing to pay). */
  checkout: async (planId: string, coupon?: string): Promise<CheckoutOrder | { free: true; subscriptionId: string }> => {
    const res = await http.post<CheckoutOrder | { free: true; subscriptionId: string }>("/subscription/checkout", { planId, coupon: coupon || undefined });
    if ("free" in res) invalidateSubscriptionCache();
    return res;
  },
  /** One payment for every package in the cart. */
  checkoutCart: async (planIds: string[], coupon?: string): Promise<CheckoutOrder | { free: true; subscriptionIds: string[] }> => {
    const res = await http.post<CheckoutOrder | { free: true; subscriptionIds: string[] }>("/subscription/checkout", { planIds: planIds.map(Number), coupon: coupon || undefined });
    if ("free" in res) invalidateSubscriptionCache();
    return res;
  },
  /** The cart priced, with the coupon on the package it helps most. */
  quoteCart: (planIds: string[], coupon?: string): Promise<CartQuote> => http.post("/subscription/cart", { planIds: planIds.map(Number), coupon: coupon || undefined }),
  verify: async (p: { orderId: string; paymentId: string; signature: string }): Promise<AccessSummary> => {
    const res = await http.post<AccessSummary>("/subscription/checkout/verify", p);
    invalidateSubscriptionCache();
    return res;
  },
  /** Checkout closed or the payment failed: closes the order's pending requests. */
  cancel: async (orderId: string, reason?: string): Promise<AccessSummary> => {
    const res = await http.post<AccessSummary>("/subscription/checkout/cancel", { orderId, reason: reason?.slice(0, 200) });
    invalidateSubscriptionCache();
    return res;
  },
  /** The student's receipts (newest first) and one full receipt. */
  receipts: (): Promise<Receipt[]> => (DEMO_MODE ? Promise.resolve([]) : http.get("/subscription/receipts")),
  receipt: (id: string): Promise<Receipt> => http.get(`/subscription/receipts/${encodeURIComponent(id)}`),
};

/* ------------------------------------------------------------------ notes */

export interface NoteOwner {
  category: "class" | "entrance";
  id: string;
  name: string;
  level?: number | null;
  total: number;
  free: number;
  unlocked: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  category: "class" | "entrance";
  classId?: string;
  examId?: string;
  ownerName?: string;
  subjectId?: string;
  subjectName?: string;
  topicId?: string;
  topicName?: string;
  excerpt?: string;
  body?: string;
  hasFile: boolean;
  fileName?: string;
  fileSize?: number;
  isFree: boolean;
  isActive: boolean;
  displayOrder: number;
  locked: boolean;
  updatedAt?: string;
}

export interface NotesPage {
  owners: NoteOwner[];
  selected: NoteOwner | null;
  notes: NoteItem[];
}

/** Opens a protected PDF (the token can't go in a link, so the file is fetched and shown from memory). */
async function openPdf(path: string, fileName = "notes.pdf"): Promise<void> {
  const win = window.open("", "_blank");
  const res = await fetch(API_BASE_URL + path, { headers: { Authorization: `Bearer ${tokenStore.get() ?? ""}`, Accept: "application/pdf" } });
  if (!res.ok) {
    win?.close();
    let message = "Couldn't open the file.";
    try {
      message = (await res.json()).message ?? message;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, { message, code: "file_failed" });
  }
  const url = URL.createObjectURL(await res.blob());
  if (win) win.location.href = url;
  else {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const notesService = {
  list: (owner?: { category: string; id: string }): Promise<NotesPage> =>
    DEMO_MODE ? Promise.resolve({ owners: [], selected: null, notes: [] }) : http.get("/notes", { query: owner ? { category: owner.category, ownerId: owner.id } : undefined }),
  get: (id: string): Promise<NoteItem> => http.get(`/notes/${id}`),
  openFile: (n: Pick<NoteItem, "id" | "fileName">) => openPdf(`/notes/${n.id}/file`, n.fileName),
};

/* ------------------------------------------------------------------ PYQ: one paper per subject per year */

/** A subject's yearly PYQ papers. A paper is as long as the exam's paper for that subject. */
export interface PyqSubject {
  id: string;
  name: string;
  icon: string | null;
  /** Questions and minutes in one paper (the exam's pattern). */
  paperQuestions: number;
  paperMinutes: number;
  total: number;
  /** Newest first. */
  years: { year: number; count: number }[];
}

/** The course chosen in My Profile (the only one a student sees). */
export interface PyqCourse {
  category: "class" | "entrance";
  id: string;
  name: string;
  total: number;
  unlocked: boolean;
  hasBasicOnly: boolean;
  upgradePlanId: string | null;
  subjects: PyqSubject[];
}

export interface PyqQuestionItem {
  id: string;
  number: number;
  year: number;
  text: string;
  /** Rich text from the question editor (cleaned on the server). */
  textHtml?: string | null;
  textHi?: string | null;
  imageUrl?: string | null;
  difficulty: Difficulty;
  marks: number;
  subjectId: string;
  subject: string | null;
  topic: string | null;
  options: { key: OptionKey; text: string; html?: string | null; textHi?: string | null; imageUrl?: string | null }[];
  /** "B", or every correct option of a multiple-correct question ("AC"). */
  correctOption: string;
  multiple?: boolean;
  explanation: string | null;
  explanationHtml?: string | null;
  explanationHi?: string | null;
}

export interface PyqArchivePage {
  owners: Omit<PyqCourse, "subjects">[];
  selected: PyqCourse | null;
  selectedSubjectId: string | null;
  selectedYear: number | null;
  testMeta: {
    minQuestions: number;
    marksPerQuestion: number;
    negativeMarks: number;
    screenLock: boolean;
    maxWarnings: number;
    boardId: string | null;
  } | null;
  /** One paper's questions with solutions: only when a subject and year are asked for (and unlocked). */
  questions: PyqQuestionItem[];
}

export const pyqService = {
  /** The papers of the profile's course; with subjectId + year, that paper's questions too. */
  list: (params?: { subjectId?: string; year?: number }): Promise<PyqArchivePage> =>
    DEMO_MODE
      ? Promise.resolve({ owners: [], selected: null, selectedSubjectId: null, selectedYear: null, testMeta: null, questions: [] })
      : http.get("/pyqs", { query: params }),
};

export interface NoteInput {
  category: "class" | "entrance";
  classId?: string | null;
  examId?: string | null;
  subjectId?: string | null;
  topicId?: string | null;
  title: string;
  body?: string;
  file?: File | null;
  removeFile?: boolean;
  isFree: boolean;
  isActive: boolean;
  displayOrder?: number;
}

const toForm = (n: NoteInput) => {
  const f = new FormData();
  f.set("category", n.category);
  if (n.classId) f.set("classId", n.classId);
  if (n.examId) f.set("examId", n.examId);
  if (n.subjectId) f.set("subjectId", n.subjectId);
  if (n.topicId) f.set("topicId", n.topicId);
  f.set("title", n.title);
  f.set("body", n.body ?? "");
  if (n.file) f.set("file", n.file);
  if (n.removeFile) f.set("removeFile", "1");
  f.set("isFree", n.isFree ? "1" : "0");
  f.set("isActive", n.isActive ? "1" : "0");
  f.set("displayOrder", String(n.displayOrder ?? 0));
  return f;
};

export const adminNotesService = {
  list: (q?: { category?: string; ownerId?: string; q?: string }): Promise<NoteItem[]> => http.get("/admin/notes", { query: q }),
  save: (input: NoteInput, id?: string): Promise<NoteItem> => http.post(id ? `/admin/notes/${id}` : "/admin/notes", toForm(input), { timeout: 120_000 }),
  setStatus: (id: string, isActive: boolean): Promise<{ id: string; isActive: boolean }> => http.put(`/admin/notes/${id}/status`, { isActive }),
  remove: (id: string): Promise<void> => http.delete(`/admin/notes/${id}`),
  openFile: (n: Pick<NoteItem, "id" | "fileName">) => openPdf(`/notes/${n.id}/file`, n.fileName),
};

/* ------------------------------------------------------------------ practice */

export interface MistakeItem {
  questionId: string;
  text: string;
  /** Rich text from the question editor (cleaned on the server). */
  textHtml?: string | null;
  textHi?: string | null;
  imageUrl?: string | null;
  options: { key: OptionKey; text: string; html?: string | null; textHi?: string | null; imageUrl?: string | null }[];
  /** "B", or the ticked options of a multiple-correct question ("AC"), in the order A–F. */
  selected: string;
  correctOption: string;
  multiple?: boolean;
  explanation: string;
  explanationHtml?: string | null;
  explanationHi?: string | null;
  subject?: string;
  topic?: string;
  difficulty: Difficulty;
  answeredAt?: string;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  city?: string | null;
  tests: number;
  avgScore: number;
  bestScore: number;
  accuracy: number;
  isMe: boolean;
  /** Points & badge (Class 1–8 leaderboards only; null elsewhere). */
  points?: number | null;
  badge?: { label: string; tier: string; image: string | null; color: string | null } | null;
}

export interface LeaderboardOwner {
  category: "class" | "entrance";
  id: string;
  name: string | null;
}

export interface Leaderboard {
  owners: LeaderboardOwner[];
  selected: LeaderboardOwner | null;
  period: "7" | "30" | "all";
  rows: LeaderboardRow[];
  me: LeaderboardRow | null;
  totalStudents: number;
}

/* Overall rank: students ranked within their badge group (Bronze 1 with Bronze 1 …) of their course. */

export type RankLevel = "easy" | "medium" | "hard";

export interface RankBadge {
  label: string;
  tier: string;
  image: string | null;
  color: string | null;
}

export interface OverallRankRow {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ userCode?: string;
  userId?: string;
  rank: number;
  name: string;
  avatarUrl: string | null;
  city: string | null;
  points: number;
  badge: RankBadge | null;
  /** Highest practice level finished in every subject. */
  level: RankLevel;
  /** Marks obtained ÷ maximum marks over every subject at that level (best attempt of each). */
  percentage: number;
  obtained: number;
  maxMarks: number;
  accuracy: number;
  averagePercentage: number;
  completedSubjects: number;
  requiredSubjects: number;
  isMe: boolean;
}

export interface OverallRankProgress {
  subjectId: string;
  name: string;
  icon: string | null;
  /** The level is open in this subject (more than the unlock % at the level below). */
  open: boolean;
  completed: boolean;
  best: number | null;
  tests: number;
}

export interface OverallRankMe {
  ranked: boolean;
  rank: number | null;
  points: number;
  badge: RankBadge | null;
  level: RankLevel | null;
  percentage: number | null;
  obtained: number | null;
  maxMarks: number | null;
  accuracy: number | null;
  averagePercentage: number | null;
  /** The level being worked on (Easy until ranked, then the next one); null after Hard. */
  progressLevel: RankLevel | null;
  completedSubjects: number;
  requiredSubjects: number;
  reason: "incomplete" | "no_subjects" | null;
  progress: OverallRankProgress[];
}

export interface OverallRanking {
  selected: LeaderboardOwner | null;
  level?: RankLevel | null;
  /** Whether the course earns badges (otherwise everyone of the course is one group). */
  badges: boolean;
  group: RankBadge | null;
  unlockPercent?: number;
  subjects: { id: string; name: string; icon: string | null }[];
  rows: OverallRankRow[];
  totalRanked: number;
  me: OverallRankMe | null;
}
export type ReportReason = "wrong_answer" | "wrong_options" | "typo" | "unclear" | "image" | "other";

export const practiceService = {
  /** `viewAs`: an admin reading one student's rank (read-only). */
  overallRank: (q: { category?: string; ownerId?: string; level?: RankLevel } = {}, viewAs?: string): Promise<OverallRanking> =>
    DEMO_MODE ? demoOnly() : http.get("/leaderboard/overall", { query: q, viewAs }),
  mistakes: (subjectId?: string): Promise<{ subjects: { id: string; name: string; total: number }[]; items: MistakeItem[] }> =>
    DEMO_MODE ? Promise.resolve({ subjects: [], items: [] }) : http.get("/mistakes", { query: { subjectId } }),
  leaderboard: (q: { category?: string; ownerId?: string; period?: string }): Promise<Leaderboard> =>
    DEMO_MODE ? demoOnly() : http.get("/leaderboard", { query: q }),
  report: (questionId: string, reason: ReportReason, message?: string): Promise<{ reported: boolean }> =>
    DEMO_MODE ? demoOnly() : http.post(`/questions/${questionId}/report`, { reason, message }),
};

/* ------------------------------------------------------------------ admin reports */

export const adminReportsService = {
  revenue: (): Promise<RevenueReport> => http.get("/admin/revenue"),
  questionReports: (status: "open" | "resolved" | "dismissed" | "all" = "open"): Promise<{ counts: Record<string, number>; items: QuestionReportItem[] }> =>
    http.get("/admin/question-reports", { query: { status } }),
  setReportStatus: (id: string, status: "open" | "resolved" | "dismissed"): Promise<QuestionReportItem> => http.put(`/admin/question-reports/${id}`, { status }),
  /** Downloads the students CSV with the auth header. */
  async exportStudents(): Promise<void> {
    const res = await fetch(API_BASE_URL + "/admin/students/export", { headers: { Authorization: `Bearer ${tokenStore.get() ?? ""}` } });
    if (!res.ok) throw new ApiError(res.status, { message: "Couldn't download the list.", code: "export_failed" });
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `students-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};

/* ------------------------------------------------------------------ attempts */

export const attemptExtras = {
  // keepalive: still delivered when the student is switching away or closing the tab.
  focusLost: (attemptId: string): Promise<{ focusLosses: number }> => (DEMO_MODE ? Promise.resolve({ focusLosses: 0 }) : http.post(`/attempts/${attemptId}/focus-lost`, undefined, { keepalive: true })),
  continueHere: (attemptId: string) => http.post(`/attempts/${attemptId}/continue-here`),
};
