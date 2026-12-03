import type { TestCategory, TestSelection } from "@/types/catalog";

const KEYS = ["classId", "boardId", "examId", "subjectId", "topicId"] as const;

/** Encode a selection as a /test/start query string (used for "recommended test" deep links). */
export function selectionToQuery(sel: TestSelection): string {
  const p = new URLSearchParams({ category: sel.category });
  KEYS.forEach((k) => sel[k] && p.set(k, sel[k] as string));
  if (sel.mode && sel.mode !== "topic") p.set("mode", sel.mode);
  if (sel.set) p.set("set", sel.set);
  return p.toString();
}

export function queryToSelection(params: URLSearchParams): TestSelection | null {
  const category = params.get("category") as TestCategory | null;
  if (category !== "class" && category !== "entrance") return null;
  const sel: TestSelection = { category };
  KEYS.forEach((k) => {
    const v = params.get(k);
    if (v) sel[k] = v;
  });
  const mode = params.get("mode");
  // Only the two test types students can start now (old mock / pattern / paper links open the type step).
  if (mode === "topic" || mode === "practice") sel.mode = mode;
  return sel;
}
