import type { AdaptiveEngineConfig, DifficultyScopeStats } from "@/types/adaptive";
import type {
  AdminCatalog,
  AdminQuestion,
  AdminResultRow,
  AdminResultStudent,
  AdminStudent,
  AdminStudentResults,
  BulkImportRow,
  CatalogNode,
  CatalogPayloads,
  CatalogType,
  PlatformAnalytics,
  QuestionPayload,
} from "@/types/admin";
import type { AdminTestRules, CourseRuleOverride, TestSummaryConfig } from "@/types/test";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoAdmin } from "./demo/api";

/** All endpoints require role admin|content_manager (enforced by backend middleware). */
export const adminService = {
  analytics: (): Promise<PlatformAnalytics> => (DEMO_MODE ? demoAdmin.analytics() : http.get("/admin/analytics")),
  students: (): Promise<AdminStudent[]> => (DEMO_MODE ? demoAdmin.students() : http.get("/admin/students")),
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
        id: q.id || undefined,
      },
    }),
  saveQuestion: (input: QuestionPayload, id?: string): Promise<AdminQuestion> =>
    DEMO_MODE ? demoAdmin.saveQuestion(input, id) : id ? http.put(`/admin/questions/${id}`, input) : http.post("/admin/questions", input),
  setQuestionStatus: (id: string, status: AdminQuestion["status"]): Promise<{ id: string; status: AdminQuestion["status"] }> =>
    http.put(`/admin/questions/${id}/status`, { status }),
  deleteQuestion: (id: string): Promise<void> => (DEMO_MODE ? demoAdmin.deleteQuestion(id) : http.delete(`/admin/questions/${id}`)),
  /** POST /admin/questions/import – real API accepts the CSV file and validates server-side. */
  importQuestions: (rows: BulkImportRow[], file?: File): Promise<{ imported: number; failed: number }> => {
    if (DEMO_MODE) return demoAdmin.importQuestions(rows);
    const fd = new FormData();
    if (file) fd.append("file", file);
    return http.post("/admin/questions/import", fd, { timeout: 60000 });
  },

  /* ---------------------------------------------------------- catalog management */
  catalog: (): Promise<AdminCatalog> => (DEMO_MODE ? demoAdmin.catalog() : http.get("/admin/catalog")),
  saveCatalogItem: <T extends CatalogType>(type: T, payload: CatalogPayloads[T], id?: string): Promise<AdminCatalog> =>
    DEMO_MODE ? demoAdmin.saveCatalogItem(type, payload, id) : id ? http.put(`/admin/catalog/${type}/${id}`, payload) : http.post(`/admin/catalog/${type}`, payload),
  deleteCatalogItem: (type: CatalogType, id: string): Promise<AdminCatalog> =>
    DEMO_MODE ? demoAdmin.deleteCatalogItem(type, id) : http.delete(`/admin/catalog/${type}/${id}`),
  catalogTree: (): Promise<CatalogNode[]> => (DEMO_MODE ? demoAdmin.catalogTree() : http.get("/admin/catalog/tree")),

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
}
