import type { PracticeLevel } from "@/types/catalog";
import { http } from "./http";

/* ------------------------------------------------------------------ test types (topic test / practice test) */

export type TestMode = "topic" | "practice" | "pyq" | "mock" | "pattern" | "paper";

export interface PracticeLevelInfo {
  available: boolean;
  questions: number;
  minutes: number;
  open?: boolean;
  best?: number | null;
  tests?: number;
}

/** The test types for a subject; the length of each is set by the super admin. */
export interface TestModes {
  topic: { questions: number; minutes: number };
  /** Practice test (whole subject): shorter when the subject holds fewer questions. */
  practice: {
    available: boolean;
    questions: number;
    minutes: number;
    topics: number;
    /** Each level: only questions of that difficulty; open = unlocked for this student, best = their best %. */
    levels?: Record<PracticeLevel, PracticeLevelInfo>;
    /** Score more than this (%) at a level to open the next one. */
    unlockPercent?: number;
  };
  /** Previous Year Questions (Intermediate / Advance plans). */
  pyq?: { available: boolean; questions: number; testQuestions?: number; minutes: number; years: { year: number; questions: number }[] };
}

export const testModeService = {
  forSubject: (subjectId: string): Promise<TestModes> => http.get(`/tests/modes?subject_id=${encodeURIComponent(subjectId)}`),
};

/* ------------------------------------------------------------------ parent report (super admin) */

export interface ParentReport {
  student: { firstName: string; class: string | null; targetExam: string | null; memberSince: string };
  skill: number | null;
  /** overall: the average marks % over all tests; overallChange: how much this week's tests moved it (points). */
  week: { tests: number; avgPercent: number; accuracy: number; overall?: number | null; overallChange?: number | null; skill: number | null; skillChange: number | null; weak: string[] };
  month: { tests: number; avgPercent: number; accuracy: number; minutes: number; strong: string[]; weak: string[] };
  totalTests: number;
  recent: { title: string | null; percent: number; accuracy: number; date: string }[];
  generatedAt: string;
}

/** A student with their parent and every child of that parent (same parent number), each with a report. */
export interface StudentParentDetails {
  student: {
    id: string;
    name: string;
    email: string;
    mobile: string;
    class: string | null;
    board: string | null;
    targetExam: string | null;
    city: string | null;
    dateOfBirth: string | null;
    status: string;
    verified: boolean;
    joinedAt: string;
  };
  parent: { name: string | null; mobile: string | null; email: string | null };
  children: { id: string; name: string; report: ParentReport }[];
}

/** A course the student has: a bought package, the class / exam in the profile, or tests taken. */
export interface MyCourse {
  category: "class" | "entrance";
  id: string;
  name: string;
  /** A running package for this course. */
  package: boolean;
  /** Tests taken in it. */
  tests: number;
  /** The course the portal shows now. */
  active: boolean;
}

export const courseService = {
  /** GET /profile/courses */
  mine: (): Promise<MyCourse[]> => http.get("/profile/courses"),
  /** PUT /profile/course — show this course across the portal. */
  switchTo: (c: Pick<MyCourse, "category" | "id">): Promise<{ courses: MyCourse[] }> => http.put("/profile/course", { category: c.category, id: Number(c.id) }),
};

export const parentService = {
  /** GET /admin/students/{id}/parent-report */
  forStudent: (studentId: string): Promise<StudentParentDetails> => http.get(`/admin/students/${encodeURIComponent(studentId)}/parent-report`),
  /** PUT /admin/students/{id}/parent */
  update: (studentId: string, p: { parentName: string | null; parentMobile: string | null; parentEmail: string | null }): Promise<StudentParentDetails> =>
    http.put(`/admin/students/${encodeURIComponent(studentId)}/parent`, p),
  /**
   * POST /admin/students/{id}/parent-report/pdf — keeps the PDF (and its preview picture) for 7 days,
   * emails the PDF to the parent when there is a parent email, and returns the link for the WhatsApp message.
   */
  uploadPdf: (studentId: string, pdf: File, preview: File | null): Promise<{ url: string; pdfUrl: string; emailedTo: string | null; expiresAt: string }> => {
    const f = new FormData();
    f.append("pdf", pdf);
    if (preview) f.append("preview", preview);
    return http.post(`/admin/students/${encodeURIComponent(studentId)}/parent-report/pdf`, f);
  },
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
