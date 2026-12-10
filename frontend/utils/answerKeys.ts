import { OPTION_KEYS, type OptionKey } from "@/types/test";

/** The option letters a question has (2 to 6: A, B, C…), from its options keyed by letter. */
export function optionKeysOf(options: Partial<Record<OptionKey, unknown>> | null | undefined): OptionKey[] {
  return OPTION_KEYS.filter((k) => options?.[k] !== undefined);
}

/**
 * An answer is a string of option letters: "B" for a single-correct question, "AC" for a
 * multiple-correct one (always sorted, no repeats). null = not answered. The same format the API uses.
 */
export type AnswerKeys = string;

/** "CA" → "AC"; "" → null. */
export function normaliseKeys(keys: string | null | undefined): AnswerKeys | null {
  if (!keys) return null;
  const out = Array.from(new Set(keys.toUpperCase().replace(/[^A-F]/g, "").split(""))).sort().join("");
  return out || null;
}

/** Is this option part of the answer? */
export function hasKey(keys: string | null | undefined, key: OptionKey): boolean {
  return !!keys && keys.includes(key);
}

/** Tick / untick one option of a multiple-correct answer. */
export function toggleKey(keys: string | null | undefined, key: OptionKey): AnswerKeys | null {
  return normaliseKeys(hasKey(keys, key) ? (keys ?? "").replace(key, "") : `${keys ?? ""}${key}`);
}

export type AnswerStatus = "correct" | "partial" | "wrong" | "skipped";

/**
 * How an answered question went: right, partly right (multiple correct: some right options and marks
 * earned), wrong, or not answered.
 */
export function answerStatus(q: { selected: string | null; correctOption: string; score?: number | null }): AnswerStatus {
  const picked = normaliseKeys(q.selected);
  if (!picked) return "skipped";
  const correct = normaliseKeys(q.correctOption) ?? "";
  if (picked === correct) return "correct";
  return correct.length > 1 && (q.score ?? 0) > 0 ? "partial" : "wrong";
}

/** "AC" → "A, C" for showing to people. */
export function formatKeys(keys: string | null | undefined): string {
  return (keys ?? "").split("").join(", ");
}
