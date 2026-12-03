import type { Board, EntranceExam, SchoolClass, Subject, TestCategory, Topic } from "@/types/catalog";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoCatalog } from "./demo/api";

export const catalogService = {
  /** GET /catalog/classes */
  classes: (): Promise<SchoolClass[]> => (DEMO_MODE ? demoCatalog.classes() : http.get("/catalog/classes")),
  /** GET /catalog/boards */
  boards: (): Promise<Board[]> => (DEMO_MODE ? demoCatalog.boards() : http.get("/catalog/boards")),
  /** GET /catalog/exams */
  exams: (): Promise<EntranceExam[]> => (DEMO_MODE ? demoCatalog.exams() : http.get("/catalog/exams")),
  /** GET /catalog/subjects?category=class&scope=class-11 */
  subjects: (category: TestCategory, scope: string): Promise<Subject[]> =>
    DEMO_MODE ? demoCatalog.subjects(category, scope) : http.get("/catalog/subjects", { query: { category, scope } }),
  /** GET /catalog/subjects/{subject}/topics — each with its active question count. */
  topics: (subjectId: string): Promise<Topic[]> => (DEMO_MODE ? demoCatalog.topics(subjectId) : http.get(`/catalog/subjects/${subjectId}/topics`)),
};
