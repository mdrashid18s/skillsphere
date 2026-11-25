/**
 * DEMO MODE ONLY: an in-memory, editable copy of the sample catalog for the admin screens.
 * Mirrors backend CatalogManagementService (including the "in use" delete guard).
 * Edits last for this browser session and do not change the demo student wizard.
 */
import { ApiError } from "@/types/api";
import type { AdminCatalog, CatalogPayloads, CatalogType } from "@/types/admin";
import { BOARDS, CLASSES, EXAMS, SUBJECTS, subjectIdsForClass, subjectIdsForExam } from "./catalog.data";
import { generatePool } from "./questions.data";

let state: AdminCatalog | null = null;
let seq = 1;

/** Subtopic ids in this view are "<topicId>:<subtopicId>" so Science's shared pools stay unique. */
export function demoAdminCatalog(): AdminCatalog {
  if (state) return state;
  state = {
    classes: CLASSES.map((c) => ({ id: c.id, level: c.level, name: c.name, isActive: true, subjectIds: subjectIdsForClass(c.level), questionCount: 0 })),
    boards: BOARDS.map((b) => ({ id: b.id, name: b.name, description: b.description ?? null, isActive: true })),
    exams: EXAMS.map((e) => ({ id: e.id, name: e.name, shortName: e.shortName, conductedBy: e.conductedBy, description: e.description ?? null, isActive: true, subjectIds: subjectIdsForExam(e.id), questionCount: 0 })),
    subjects: SUBJECTS.map((s) => {
      const topics = s.topics.map((t, ti) => {
        const subtopics = t.subtopics.map((st, si) => ({ id: `${t.id}:${st.id}`, name: st.name, sortOrder: si, questionCount: generatePool(st.id, 40, 1).length }));
        return { id: t.id, name: t.name, sortOrder: ti, questionCount: subtopics.reduce((n, x) => n + x.questionCount, 0), subtopics };
      });
      return { id: s.id, name: s.name, icon: s.icon, questionCount: topics.reduce((n, x) => n + x.questionCount, 0), topics };
    }),
  };
  return state;
}

const clone = (): AdminCatalog => JSON.parse(JSON.stringify(demoAdminCatalog())) as AdminCatalog;
const newId = (prefix: string) => `${prefix}-new-${seq++}`;
const invalid = (field: string, msg: string) => new ApiError(422, { message: "Validation failed", code: "validation_failed", errors: { [field]: [msg] } });

export function demoSaveCatalogItem<T extends CatalogType>(type: T, raw: CatalogPayloads[T], id?: string): AdminCatalog {
  const c = demoAdminCatalog();
  const name = (raw as { name: string }).name?.trim();
  if (!name) throw invalid("name", "Name is required.");

  switch (type) {
    case "classes": {
      const v = raw as CatalogPayloads["classes"];
      if (c.classes.some((x) => x.level === v.level && x.id !== id)) throw invalid("level", "Another class already uses this level.");
      const item = { name, level: v.level, isActive: v.isActive };
      if (id) Object.assign(c.classes.find((x) => x.id === id) ?? {}, item);
      else c.classes.push({ id: newId("class"), questionCount: 0, subjectIds: [], ...item });
      c.classes.sort((a, b) => a.level - b.level);
      break;
    }
    case "boards": {
      const v = raw as CatalogPayloads["boards"];
      if (c.boards.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.id !== id)) throw invalid("name", "A board with this name already exists.");
      const item = { name, description: v.description, isActive: v.isActive };
      if (id) Object.assign(c.boards.find((x) => x.id === id) ?? {}, item);
      else c.boards.push({ id: newId("board"), ...item });
      break;
    }
    case "exams": {
      const v = raw as CatalogPayloads["exams"];
      if (c.exams.some((x) => x.shortName.toLowerCase() === v.shortName.trim().toLowerCase() && x.id !== id)) throw invalid("shortName", "Another exam uses this short name.");
      const item = { name, shortName: v.shortName.trim(), conductedBy: v.conductedBy, description: v.description, isActive: v.isActive };
      if (id) Object.assign(c.exams.find((x) => x.id === id) ?? {}, item);
      else c.exams.push({ id: newId("exam"), questionCount: 0, subjectIds: [], ...item });
      break;
    }
    case "subjects": {
      const v = raw as CatalogPayloads["subjects"];
      if (c.subjects.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.id !== id)) throw invalid("name", "A subject with this name already exists.");
      if (id) Object.assign(c.subjects.find((x) => x.id === id) ?? {}, { name, icon: v.icon });
      else c.subjects.push({ id: newId("subject"), name, icon: v.icon, questionCount: 0, topics: [] });
      break;
    }
    case "topics": {
      const v = raw as CatalogPayloads["topics"];
      const subject = id ? c.subjects.find((s) => s.topics.some((t) => t.id === id)) : c.subjects.find((s) => s.id === v.subjectId);
      if (!subject) throw invalid("subjectId", "Subject not found.");
      if (subject.topics.some((t) => t.name.toLowerCase() === name.toLowerCase() && t.id !== id)) throw invalid("name", "This subject already has a topic with that name.");
      if (id) Object.assign(subject.topics.find((t) => t.id === id) ?? {}, { name });
      else subject.topics.push({ id: newId("topic"), name, sortOrder: subject.topics.length, questionCount: 0, subtopics: [] });
      break;
    }
    case "subtopics": {
      const v = raw as CatalogPayloads["subtopics"];
      const topic = c.subjects.flatMap((s) => s.topics).find((t) => (id ? t.subtopics.some((st) => st.id === id) : t.id === v.topicId));
      if (!topic) throw invalid("topicId", "Topic not found.");
      if (topic.subtopics.some((st) => st.name.toLowerCase() === name.toLowerCase() && st.id !== id)) throw invalid("name", "This topic already has a subtopic with that name.");
      if (id) Object.assign(topic.subtopics.find((st) => st.id === id) ?? {}, { name });
      else topic.subtopics.push({ id: newId("subtopic"), name, sortOrder: topic.subtopics.length, questionCount: 0 });
      break;
    }
  }
  return clone();
}

export function demoDeleteCatalogItem(type: CatalogType, id: string): AdminCatalog {
  const c = demoAdminCatalog();
  const inUse = (n: number, label: string) => {
    if (n > 0) throw new ApiError(409, { message: `Can’t delete “${label}”: ${n} questions still use it. Move or remove them first, or mark it inactive.`, code: "in_use" });
  };
  const remove = <X extends { id: string }>(arr: X[]) => {
    const i = arr.findIndex((x) => x.id === id);
    if (i >= 0) arr.splice(i, 1);
  };
  switch (type) {
    case "classes": {
      const x = c.classes.find((i) => i.id === id);
      if (x && !x.id.includes("-new-")) inUse(1, x.name); // seeded classes have demo tests attached
      remove(c.classes);
      break;
    }
    case "exams": {
      const x = c.exams.find((i) => i.id === id);
      if (x && !x.id.includes("-new-")) inUse(1, x.name);
      remove(c.exams);
      break;
    }
    case "boards":
      remove(c.boards);
      break;
    case "subjects": {
      const s = c.subjects.find((x) => x.id === id);
      if (s) inUse(s.questionCount, s.name);
      remove(c.subjects);
      break;
    }
    case "topics":
      for (const s of c.subjects) {
        const t = s.topics.find((x) => x.id === id);
        if (t) inUse(t.questionCount, t.name);
        remove(s.topics);
      }
      break;
    case "subtopics":
      for (const s of c.subjects)
        for (const t of s.topics) {
          const st = t.subtopics.find((x) => x.id === id);
          if (st) inUse(st.questionCount, st.name);
          remove(t.subtopics);
        }
      break;
  }
  return clone();
}

export function demoAdminCatalogSnapshot(): AdminCatalog {
  return clone();
}
