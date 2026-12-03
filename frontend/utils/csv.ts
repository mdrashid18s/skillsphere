import type { AdminQuestionInput, BulkImportRow } from "@/types/admin";
import type { Difficulty, OptionKey } from "@/types/test";

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

/** Questions go to a topic (there are no subtopics). A "subtopic" column in older sheets is ignored. */
export const IMPORT_COLUMNS = ["category", "scope", "subject", "topic", "difficulty", "question", "option_a", "option_b", "option_c", "option_d", "correct_option", "explanation", "marks"] as const;

export const SAMPLE_CSV =
  IMPORT_COLUMNS.join(",") +
  "\nentrance,JEE Main,Physics,Kinematics,medium,\"A ball is projected at 45° with 20 m/s. Range? (g = 10 m/s²)\",40 m,20 m,80 m,10 m,A,\"R = u² sin2θ / g = 400/10 = 40 m\",4" +
  "\nclass,Class 10,Mathematics,Algebra,easy,Solve 2x + 3 = 11,4,3,5,7,A,2x = 8 so x = 4,4\n";

/** Validate rows client-side for preview. The server re-validates everything on import. */
export function toImportRows(table: string[][]): { rows: BulkImportRow[]; headerError: string | null } {
  const [header, ...body] = table;
  if (!header) return { rows: [], headerError: "The file is empty." };
  const h = header.map((x) => x.trim().toLowerCase());
  const missing = IMPORT_COLUMNS.filter((c) => !h.includes(c));
  if (missing.length) return { rows: [], headerError: `Missing columns: ${missing.join(", ")}` };
  const idx = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, h.indexOf(c)])) as Record<(typeof IMPORT_COLUMNS)[number], number>;

  const rows = body.map<BulkImportRow>((r, i) => {
    const get = (c: (typeof IMPORT_COLUMNS)[number]) => (r[idx[c]] ?? "").trim();
    const errors: string[] = [];
    const category = get("category").toLowerCase();
    const difficulty = get("difficulty").toLowerCase();
    const correct = get("correct_option").toUpperCase();
    const marks = Number(get("marks") || 4);
    if (category !== "class" && category !== "entrance") errors.push("category must be class or entrance");
    if (!["easy", "medium", "hard"].includes(difficulty)) errors.push("difficulty must be easy, medium or hard");
    if (!["A", "B", "C", "D"].includes(correct)) errors.push("correct_option must be A–D");
    (["scope", "subject", "topic", "question", "option_a", "option_b", "option_c", "option_d"] as const).forEach((c) => !get(c) && errors.push(`${c} is required`));
    const opts = [get("option_a"), get("option_b"), get("option_c"), get("option_d")];
    if (new Set(opts.map((o) => o.toLowerCase())).size < 4 && opts.every(Boolean)) errors.push("options must be distinct");
    if (!Number.isFinite(marks) || marks <= 0) errors.push("marks must be a positive number");

    const data: Partial<AdminQuestionInput> = {
      category: category as AdminQuestionInput["category"],
      scope: get("scope"),
      subject: get("subject"),
      topic: get("topic"),
      difficulty: difficulty as Difficulty,
      text: get("question"),
      options: { A: opts[0] ?? "", B: opts[1] ?? "", C: opts[2] ?? "", D: opts[3] ?? "" },
      correctOption: correct as OptionKey,
      explanation: get("explanation"),
      marks,
      status: "draft",
    };
    return { line: i + 2, data, errors };
  });
  return { rows, headerError: null };
}
