import type { Difficulty, OptionKey } from "@/types/test";
import { http } from "./http";

/* ------------------------------------------------------------------ test modes (mock / exam-pattern / practice papers) */

export type TestMode = "topic" | "mock" | "pattern" | "paper";

export interface TestModes {
  mock: { available: boolean; questions: number; minutes: number; topics: number };
  /** Exam-pattern paper: original questions in the board / exam pattern (not an official past paper). */
  pattern?: { available: boolean; questions: number };
  /** Practice papers Set 1–N: fixed full papers from the question bank (not official past papers). */
  papers?: { available: boolean; sets: number; questions: number };
}

export const testModeService = {
  forSubject: (subjectId: string): Promise<TestModes> => http.get(`/tests/modes?subject_id=${encodeURIComponent(subjectId)}`),
};

/* ------------------------------------------------------------------ bookmarks */

export interface BookmarkItem {
  questionId: string;
  savedAt: string;
  note: string | null;
  text: string;
  textHi: string | null;
  imageUrl: string | null;
  options: { key: OptionKey; text: string; textHi: string | null }[];
  /** False until a test containing the question was submitted: answer and explanation stay hidden. */
  revealed: boolean;
  selected: OptionKey | null;
  correctOption: OptionKey | null;
  explanation: string | null;
  explanationHi: string | null;
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  difficulty: Difficulty;
}

export const bookmarkService = {
  list: (subjectId?: string): Promise<{ subjects: { id: string; name: string; total: number }[]; items: BookmarkItem[] }> =>
    http.get(subjectId ? `/bookmarks?subjectId=${subjectId}` : "/bookmarks"),
  ids: (): Promise<string[]> => http.get("/bookmarks/ids"),
  save: (questionId: string, note?: string): Promise<{ saved: true }> => http.post(`/bookmarks/${questionId}`, { note: note || null }),
  remove: (questionId: string): Promise<{ saved: false }> => http.delete(`/bookmarks/${questionId}`),
};

/* ------------------------------------------------------------------ parent report */

export interface ParentSettings {
  parentName: string | null;
  parentEmail: string | null;
  weekly: boolean;
  link: string;
}

export interface ParentReport {
  student: { firstName: string; class: string | null; targetExam: string | null; memberSince: string };
  skill: number | null;
  week: { tests: number; avgPercent: number; accuracy: number; skill: number | null; skillChange: number | null; weak: string[] };
  month: { tests: number; avgPercent: number; accuracy: number; minutes: number; strong: string[]; weak: string[] };
  totalTests: number;
  recent: { title: string | null; percent: number; accuracy: number; date: string }[];
  generatedAt: string;
}

export const parentService = {
  settings: (): Promise<ParentSettings> => http.get("/parent-report"),
  update: (p: { parentName: string | null; parentEmail: string | null; weekly: boolean }): Promise<ParentSettings> => http.put("/parent-report", p),
  send: (): Promise<{ sent: true }> => http.post("/parent-report/send"),
  newLink: (): Promise<ParentSettings> => http.post("/parent-report/link"),
  publicReport: (token: string): Promise<ParentReport> => http.get(`/public/parent-report/${encodeURIComponent(token)}`),
};

/* ------------------------------------------------------------------ referrals */

export interface ReferralSummary {
  code: string;
  link: string;
  bonusPerFriend: number;
  joined: number;
  rewarded: number;
  bonusTests: number;
}

export const referralService = {
  summary: (): Promise<ReferralSummary> => http.get("/referrals"),
};
