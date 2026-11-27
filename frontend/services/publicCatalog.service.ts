import type { TestCategory } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";
import type { SubjectIcon } from "@/types/admin";
import { http } from "./http";

/** Public (no sign-in) catalog used by /tests/class and /tests/entrance. */
export interface PublicClass {
  slug: string;
  name: string;
  level: number;
  stage: string;
  subjectCount: number;
  questionCount: number;
  /** Previous-year questions available for this class. */
  planPrice: number | null;
  planTests: number | null;
}

export interface PublicExam {
  slug: string;
  name: string;
  shortName: string;
  conductedBy: string | null;
  description: string | null;
  subjectCount: number;
  questionCount: number;
  /** Previous-year questions available for this exam. */
  planPrice: number | null;
  planTests: number | null;
}

export interface PublicCatalog {
  freeTestLimit: number;
  rules: TestSummaryConfig;
  classes: PublicClass[];
  exams: PublicExam[];
}

export interface FreeTest {
  subjectId: string;
  subject: string;
  icon: SubjectIcon;
  topicId: string;
  topic: string;
  subtopicId: string;
  subtopic: string;
}

export interface PublicOwnerDetail {
  category: TestCategory;
  owner: { id: string; slug: string; name: string; shortName: string; description: string | null; conductedBy: string | null; level: number | null };
  subjects: {
    id: string;
    name: string;
    icon: SubjectIcon;
    description: string | null;
    questionCount: number;
    topics: { id: string; name: string; subtopics: { id: string; name: string; questionCount: number }[] }[];
  }[];
  freeTests: FreeTest[];
  freeTestLimit: number;
  rules: TestSummaryConfig;
  plan: { id: string; name: string; price: number; testCount: number | null; features: string[]; durationDays: number | null } | null;
}

let listOnce: Promise<PublicCatalog> | null = null;

export const publicCatalogService = {
  list: (): Promise<PublicCatalog> => http.get("/public/catalog"),
  /** Same data shared by every section of one page load (a refresh fetches fresh data from the database). */
  listShared: (): Promise<PublicCatalog> => (listOnce ??= http.get<PublicCatalog>("/public/catalog").catch((e) => {
    listOnce = null;
    throw e;
  })),
  detail: (category: TestCategory, slug: string): Promise<PublicOwnerDetail> => http.get(`/public/catalog/${category}/${slug}`),
};
