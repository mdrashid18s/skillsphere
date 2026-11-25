import type { SelectionLabels, TestSelection } from "@/types/catalog";
import { BOARDS, CLASSES, EXAMS, findSubject, findTopic, subtopicName } from "./catalog.data";

export function labelsFor(sel: TestSelection): SelectionLabels {
  const subject = findSubject(sel.subjectId);
  const topic = findTopic(sel.subjectId, sel.topicId);
  return {
    category: sel.category === "class" ? "Class-wise" : "Entrance Exam",
    class: CLASSES.find((c) => c.id === sel.classId)?.name,
    board: BOARDS.find((b) => b.id === sel.boardId)?.name,
    exam: EXAMS.find((e) => e.id === sel.examId)?.shortName,
    subject: subject?.name,
    topic: topic?.name,
    subtopic: sel.subtopicId ? subtopicName(sel.subtopicId) : undefined,
  };
}

export function titleFor(sel: TestSelection): string {
  const l = labelsFor(sel);
  const head = sel.category === "class" ? l.class : l.exam;
  return `${head} · ${l.subject} · ${l.subtopic ?? l.topic}`;
}
