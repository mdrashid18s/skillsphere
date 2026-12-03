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

/** A topic: tests are always on a whole topic (there are no subtopics for students or admins). */
export interface Topic extends CatalogItem {
  subjectId: string;
  /** Active questions in the bank. */
  questionCount: number;
}

/** Offline demo data only (the demo catalog still groups questions this way internally). */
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
  /** Offline demo data only (never sent to the API). */
  subtopicId?: string;
  /**
   * topic (default): one whole topic; practice: the whole subject.
   * mock, pattern and paper only appear on tests taken before (no longer offered).
   */
  mode?: "topic" | "practice" | "mock" | "pattern" | "paper";
  /** Practice paper number (Set 1–10) of an old mode "paper" test. */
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
  mode?: string;
}
