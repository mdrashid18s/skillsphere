import type { AccessMap } from "@/utils/rbac";
import type { AdaptiveEngineConfig, DifficultyScopeStats } from "@/types/adaptive";
import type {
  AdminCatalog,
  AdminCourse,
  AdminOverview,
  AdminQuestion,
  AdminResultRow,
  AdminResultStudent,
  AdminStudent,
  AdminStudentResults,
  CatalogNode,
  CatalogPayloads,
  CatalogType,
  ImportReport,
  PlatformAnalytics,
  MarkingScheme,
  QuestionPayload,
  QuestionTypeItem,
  ReviewDashboard,
  ReviewDay,
  ReviewLogPage,
  ReviewSummary,
  StaffMember,
  StaffMeta,
  StaffRoleItem,
} from "@/types/admin";
import type { AdminTestRules, CourseRuleOverride, TestSummaryConfig } from "@/types/test";
import { ApiError, type ApiErrorBody } from "@/types/api";
import { API_BASE_URL, DEMO_MODE } from "@/utils/config";
import { http, tokenStore } from "./http";
import { demoAdmin } from "./demo/api";

/** The two built-in question types (the demo, and a fallback if the list can't be loaded). */
export const DEFAULT_QUESTION_TYPES: QuestionTypeItem[] = [
  { value: "single_correct", name: "Multiple choice – single correct", shortName: "Single correct", description: null, minCorrect: 1, maxCorrect: 1, multiple: false, markingScheme: "standard", active: true },
  { value: "multiple_correct", name: "Multiple choice – multiple correct", shortName: "Multiple correct", description: null, minCorrect: 2, maxCorrect: 4, multiple: true, markingScheme: "partial", active: true },
];

/** A multipart POST that reports upload progress (fetch cannot), with the same errors as http. */
function uploadWithProgress<T>(path: string, fields: Record<string, string | Blob>, onProgress?: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", API_BASE_URL + path);
    xhr.setRequestHeader("Accept", "application/json");
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.timeout = 10 * 60 * 1000;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let json: unknown = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON body */
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve((json as { data: T }).data);
      if (xhr.status === 401) tokenStore.clear();
      reject(new ApiError(xhr.status, (json as ApiErrorBody | null) ?? { message: xhr.status === 413 ? "The file is larger than the server accepts." : xhr.statusText || "Request failed" }));
    };
    xhr.onerror = () => reject(new ApiError(0, { message: "Network error. Check your connection.", code: "network_error" }));
    xhr.ontimeout = () => reject(new ApiError(0, { message: "The request timed out. Check your connection.", code: "network_error" }));
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
    xhr.send(fd);
  });
}

/** All endpoints require role admin|content_manager (enforced by backend middleware). */
export const adminService = {
  analytics: (): Promise<PlatformAnalytics> => (DEMO_MODE ? demoAdmin.analytics() : http.get("/admin/analytics")),
  /** Today's figures, the work waiting and the latest students / results (super admin). */
  overview: (): Promise<AdminOverview> => http.get("/admin/overview"),
  students: (): Promise<AdminStudent[]> => (DEMO_MODE ? demoAdmin.students() : http.get("/admin/students")),
  /** Every class and exam with its students. */
  courses: (): Promise<AdminCourse[]> => http.get("/admin/courses"),
  results: (): Promise<AdminResultRow[]> => (DEMO_MODE ? demoAdmin.results() : http.get("/admin/results")),
  resultStudents: (): Promise<AdminResultStudent[]> => http.get("/admin/results/students"),
  studentResults: (userId: string): Promise<AdminStudentResults> => http.get(`/admin/results/students/${userId}`),

  /** Loads every page of /admin/questions (the API paginates at ≤100). */
  questions: async (): Promise<AdminQuestion[]> => {
    if (DEMO_MODE) return demoAdmin.questions();
    const all: AdminQuestion[] = [];
    for (let page = 1; page <= 200; page++) {
      const items = await http.get<AdminQuestion[]>("/admin/questions", { query: { page, per_page: 100 } });
      all.push(...items);
      if (items.length < 100) break;
    }
    return all;
  },
  /** One page of the question bank, searched and filtered on the server (uses the database indexes). */
  questionPage: (q: QuestionQuery): Promise<{ data: AdminQuestion[]; meta: { page: number; perPage: number; total: number } }> =>
    http.page<AdminQuestion>("/admin/questions", {
      query: {
        page: q.page,
        per_page: q.perPage ?? 25,
        search: q.search || undefined,
        subject_id: q.subjectId || undefined,
        class_id: q.classId || undefined,
        exam_id: q.examId || undefined,
        difficulty: q.difficulty || undefined,
        status: q.status || undefined,
        missing: q.missing || undefined,
        reported: q.reported ? 1 : undefined,
        type: q.type || undefined,
        id: q.id || undefined,
      },
    }),
  saveQuestion: (input: QuestionPayload, id?: string): Promise<AdminQuestion> =>
    DEMO_MODE ? demoAdmin.saveQuestion(input, id) : id ? http.put(`/admin/questions/${id}`, input) : http.post("/admin/questions", input),
  /** One question by id (for the editor). */
  question: async (id: string): Promise<AdminQuestion | null> => (await http.get<AdminQuestion[]>("/admin/questions", { query: { id, per_page: 1 } }))[0] ?? null,
  /** Uploads an image placed inside a question's rich text; returns its address. */
  uploadQuestionMedia: (file: File): Promise<{ url: string }> => {
    const fd = new FormData();
    fd.append("image", file);
    return http.post("/admin/questions/media", fd, { timeout: 60000 });
  },
  /** retired: take out of tests · active: switch a reviewed, unchanged question back on · review: send for review · draft */
  setQuestionStatus: (id: string, status: AdminQuestion["status"]): Promise<{ id: string; status: AdminQuestion["status"] }> =>
    http.put(`/admin/questions/${id}/status`, { status }),

  /* ------------------------------------------------- review before publishing */
  /** pending: waiting (oldest first) · rejected / published: reviewed (latest first). */
  reviewQueue: (q: { state: "pending" | "rejected" | "published"; page?: number; search?: string; subjectId?: string }) =>
    http.page<AdminQuestion>("/admin/review/questions", { query: { state: q.state, page: q.page ?? 1, per_page: 20, search: q.search || undefined, subject_id: q.subjectId || undefined } }),
  reviewSummary: (): Promise<ReviewSummary> => http.get("/admin/review/summary"),
  reviewDashboard: (): Promise<ReviewDashboard> => http.get("/admin/review/dashboard"),
  /** For the review chart: each day from `from` to `to` (Y-m-d, at most 92 days, up to today), or each month with by "month" (any range; date = the month's 1st). */
  reviewDaily: (from: string, to: string, by: "day" | "month" = "day"): Promise<{ daily: ReviewDay[] }> =>
    http.get("/admin/review/daily", { query: { from, to, by: by === "month" ? by : undefined } }),
  /** Reviewer: open / correct / delete a question — refused (409 question_in_use) once it has been used in a test. */
  reviewQuestion: (id: string): Promise<AdminQuestion> => http.get(`/admin/review/questions/${id}`),
  reviewUpdateQuestion: (id: string, payload: QuestionPayload): Promise<AdminQuestion> => http.put(`/admin/review/questions/${id}`, payload),
  reviewDeleteQuestion: (id: string): Promise<void> => http.delete(`/admin/review/questions/${id}`),
  /** note: optional, kept in the Reviewer Log. */
  publishQuestion: (id: string, note?: string): Promise<AdminQuestion> => http.post(`/admin/review/questions/${id}/publish`, note?.trim() ? { note: note.trim() } : undefined),
  reviewLog: (q: { page?: number; reviewerId?: string; action?: string; questionId?: string; search?: string; from?: string; to?: string }): Promise<ReviewLogPage> =>
    http.get("/admin/review/log", {
      raw: true,
      query: { page: q.page ?? 1, per_page: 20, reviewer_id: q.reviewerId || undefined, action: q.action || undefined, question_id: q.questionId || undefined, search: q.search || undefined, from: q.from || undefined, to: q.to || undefined },
    }),
  rejectQuestion: (id: string, reason: string): Promise<AdminQuestion> => http.post(`/admin/review/questions/${id}/reject`, { reason }),

  /* ----------------------------------------------------------------- the team */
  staff: (): Promise<StaffMember[]> => http.get("/admin/staff"),
  staffMeta: (): Promise<StaffMeta> => http.get("/admin/staff/meta"),
  staffMember: (id: string): Promise<StaffMember> => http.get(`/admin/staff/${id}`),
  addStaffRole: (input: { name: string; description?: string; access?: AccessMap }): Promise<StaffRoleItem> => http.post("/admin/staff/roles", input),
  updateStaffRole: (key: string, input: { name?: string; description?: string | null; access?: AccessMap }): Promise<StaffRoleItem> => http.put(`/admin/staff/roles/${key}`, input),
  deleteStaffRole: (key: string): Promise<{ deleted: boolean }> => http.delete(`/admin/staff/roles/${key}`),
  addStaff: (input: { name: string; email: string; mobile: string; role: string; password: string; access: AccessMap }): Promise<StaffMember> => http.post("/admin/staff", input),
  updateStaff: (id: string, input: { role?: string; access?: AccessMap; password?: string; status?: "active" | "suspended" }): Promise<StaffMember> => http.put(`/admin/staff/${id}`, input),
  deleteQuestion: (id: string): Promise<void> => (DEMO_MODE ? demoAdmin.deleteQuestion(id) : http.delete(`/admin/questions/${id}`)),
  /**
   * Bulk import (CSV or Word), all or nothing. check: reads and checks the whole file, saves nothing.
   * import: saves every question in one transaction, or none (422 import_invalid). Both report upload progress.
   */
  checkImport: (file: File, onProgress?: (percent: number) => void): Promise<ImportReport> => uploadWithProgress("/admin/questions/import/check", { file }, onProgress),
  importQuestions: (file: File, checksum: string, status: "draft" | "review", onProgress?: (percent: number) => void): Promise<{ imported: number }> =>
    uploadWithProgress("/admin/questions/import", { file, checksum, status }, onProgress),
  /**
   * Downloads Question_Bank_Import_Template.csv / .docx (built from the catalog, so it imports as it is).
   * course ("class:ID" / "exam:ID") limits its course → subject → topic list to that course.
   */
  downloadImportTemplate: async (format: "csv" | "docx", course?: string): Promise<void> => {
    const token = tokenStore.get();
    const query = course ? `?course=${encodeURIComponent(course)}` : "";
    const res = await fetch(`${API_BASE_URL}/admin/questions/import/template/${format}${query}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new ApiError(res.status, { message: "The template could not be downloaded." });
    const named = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1];
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = named ?? `Question_Bank_Import_Template.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  /* ---------------------------------------------------------- catalog management */
  catalog: (): Promise<AdminCatalog> => (DEMO_MODE ? demoAdmin.catalog() : http.get("/admin/catalog")),
  saveCatalogItem: <T extends CatalogType>(type: T, payload: CatalogPayloads[T], id?: string): Promise<AdminCatalog> =>
    DEMO_MODE ? demoAdmin.saveCatalogItem(type, payload, id) : id ? http.put(`/admin/catalog/${type}/${id}`, payload) : http.post(`/admin/catalog/${type}`, payload),
  /** Active / Inactive in one click; inactive items are hidden from students. Returns the fresh catalog. */
  setCatalogStatus: (type: CatalogType, id: string, isActive: boolean): Promise<AdminCatalog> =>
    DEMO_MODE ? demoAdmin.setCatalogStatus(type, id, isActive) : http.put(`/admin/catalog/${type}/${id}/status`, { isActive }),
  deleteCatalogItem: (type: CatalogType, id: string): Promise<AdminCatalog> =>
    DEMO_MODE ? demoAdmin.deleteCatalogItem(type, id) : http.delete(`/admin/catalog/${type}/${id}`),
  catalogTree: (): Promise<CatalogNode[]> => (DEMO_MODE ? demoAdmin.catalogTree() : http.get("/admin/catalog/tree")),

  /* ---------------------------------------------------------------- question types */
  /** Single correct and multiple correct, with how many questions each has (Settings → Question Types). */
  questionTypes: (): Promise<QuestionTypeItem[]> => (DEMO_MODE ? Promise.resolve(DEFAULT_QUESTION_TYPES) : http.get("/admin/question-types")),
  /** Marking rule (multiple correct only), switch on / off, description. */
  updateQuestionType: (key: string, p: { markingScheme?: MarkingScheme; active?: boolean; description?: string | null }): Promise<QuestionTypeItem> =>
    http.put(`/admin/question-types/${key}`, p),

  /* ---------------------------------------------------------------- test rules */
  testRules: (): Promise<AdminTestRules> => (DEMO_MODE ? demoAdmin.testRules() : http.get("/admin/test-rules")),
  updateTestRules: (r: TestSummaryConfig & Partial<Omit<AdminTestRules, "courses">>): Promise<AdminTestRules> => (DEMO_MODE ? demoAdmin.updateTestRules(r) : http.put("/admin/test-rules", r)),
  /** One class's or exam's own rules; an empty object removes the override. */
  updateCourseTestRules: (type: "class" | "exam", id: string, r: CourseRuleOverride): Promise<AdminTestRules> => http.put(`/admin/test-rules/courses/${type}/${id}`, r),

  /* ------------------------------------------------------------ engine / scoring */
  adaptiveStats: (): Promise<DifficultyScopeStats[]> => (DEMO_MODE ? demoAdmin.adaptiveStats() : http.get("/admin/adaptive/stats")),
  adaptiveConfig: (): Promise<AdaptiveEngineConfig> => (DEMO_MODE ? demoAdmin.adaptiveConfig() : http.get("/admin/adaptive/config")),
  updateAdaptiveConfig: (c: AdaptiveEngineConfig): Promise<AdaptiveEngineConfig> =>
    DEMO_MODE ? demoAdmin.updateAdaptiveConfig(c) : http.put("/admin/adaptive/config", c),
};

export interface QuestionQuery {
  page: number;
  perPage?: number;
  search?: string;
  subjectId?: string;
  classId?: string;
  examId?: string;
  difficulty?: string;
  status?: string;
  missing?: "hindi" | "explanation";
  reported?: boolean;
  id?: string;
  /** Question type key: single_correct | multiple_correct. */
  type?: string;
}
