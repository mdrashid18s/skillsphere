export type TestCategory = "class" | "entrance";

export interface CatalogItem {
  id: string;
  name: string;
  description?: string;
}

export interface SchoolClass extends CatalogItem {
  level: number; // 6..12
}

export type Board = CatalogItem;

export interface EntranceExam extends CatalogItem {
  shortName: string;
  conductedBy: string;
}

export interface Subject extends CatalogItem {
  icon: "atom" | "flask" | "sigma" | "dna" | "microscope" | "book";
  topicCount: number;
}

export interface Topic extends CatalogItem {
  subjectId: string;
  subtopicCount: number;
}

export interface Subtopic extends CatalogItem {
  topicId: string;
  questionCount: number;
}

/** What the student picked in the configuration wizard. */
export interface TestSelection {
  category: TestCategory;
  classId?: string;
  boardId?: string;
  examId?: string;
  subjectId?: string;
  topicId?: string;
  subtopicId?: string;
  /** topic (default): one subtopic first; mock: full-length paper over the whole subject; pattern: exam-pattern paper; paper: practice paper. */
  mode?: "topic" | "mock" | "pattern" | "paper";
  /** Practice paper number (Set 1–10) for mode "paper". */
  set?: string;
}

/** Human readable labels for a selection (for breadcrumbs / summary). */
export interface SelectionLabels {
  category?: string;
  class?: string;
  board?: string;
  exam?: string;
  subject?: string;
  topic?: string;
  subtopic?: string;
  mode?: string;
}
