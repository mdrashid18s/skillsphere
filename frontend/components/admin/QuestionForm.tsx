"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { AdminCatalog, AdminQuestion, QuestionPayload, QuestionSource } from "@/types/admin";
import type { OptionKey } from "@/types/test";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { cn } from "@/utils/cn";
import { RichText } from "@/components/common/RichText";

const KEYS: OptionKey[] = ["A", "B", "C", "D"];
const sel = "h-11 w-full rounded-xl border bg-white px-3 text-[15px] focus:outline-none focus:ring-4 disabled:bg-navy-50 disabled:text-navy-400";
const area = "w-full rounded-xl border bg-white px-3.5 py-2.5 text-[15px] focus:outline-none focus:ring-4";
const ok = "border-navy-200 focus:border-primary-400 focus:ring-primary-100";
const bad = "border-danger-500/70 focus:ring-danger-50";

function Select({ id, label, value, onChange, error, disabled, children }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-navy-700">
        {label}
      </label>
      <select id={id} className={cn(sel, error ? bad : ok)} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-invalid={!!error || undefined}>
        {children}
      </select>
      {error && <p className="mt-1.5 text-[13px] text-danger-600">{error}</p>}
    </div>
  );
}

function initialPayload(q: AdminQuestion | undefined, catalog: AdminCatalog): QuestionPayload {
  if (q) {
    return {
      category: q.category,
      classId: q.classId ?? null,
      examId: q.examId ?? null,
      subjectId: q.subjectId ?? "",
      topicId: q.topicId ?? "",
      subtopicId: q.subtopicId ?? "",
      difficulty: q.difficulty,
      text: q.text,
      options: { ...q.options },
      correctOption: q.correctOption,
      explanation: q.explanation,
      marks: q.marks,
      status: q.status,
      source: q.source ?? "practice",
      year: q.year ?? null,
      textHi: q.textHi ?? "",
      optionsHi: { A: q.optionsHi?.A ?? "", B: q.optionsHi?.B ?? "", C: q.optionsHi?.C ?? "", D: q.optionsHi?.D ?? "" },
      explanationHi: q.explanationHi ?? "",
    };
  }
  return {
    category: "entrance",
    classId: null,
    examId: catalog.exams[0]?.id ?? null,
    subjectId: "",
    topicId: "",
    subtopicId: "",
    difficulty: "medium",
    text: "",
    options: { A: "", B: "", C: "", D: "" },
    correctOption: "A",
    explanation: "",
    marks: 4,
    status: "draft",
    source: "practice",
    year: null,
    textHi: "",
    optionsHi: { A: "", B: "", C: "", D: "" },
    explanationHi: "",
  };
}

export function QuestionForm({ initial, catalog, onSubmit, onCancel, saving }: { initial?: AdminQuestion; catalog: AdminCatalog; onSubmit: (q: QuestionPayload) => void; onCancel: () => void; saving: boolean }) {
  const [q, setQ] = useState<QuestionPayload>(() => initialPayload(initial, catalog));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showHindi, setShowHindi] = useState(() => !!initial?.textHi);
  const set = <K extends keyof QuestionPayload>(k: K, v: QuestionPayload[K]) => setQ((p) => ({ ...p, [k]: v }));

  // Cascade: class/exam → its subjects → topics → subtopics.
  const scopeSubjects = useMemo(() => {
    const ids = q.category === "class" ? catalog.classes.find((c) => c.id === q.classId)?.subjectIds : catalog.exams.find((e) => e.id === q.examId)?.subjectIds;
    return catalog.subjects.filter((s) => ids?.includes(s.id));
  }, [catalog, q.category, q.classId, q.examId]);
  const topics = scopeSubjects.find((s) => s.id === q.subjectId)?.topics ?? [];
  const subtopics = topics.find((t) => t.id === q.topicId)?.subtopics ?? [];

  const setScope = (patch: Partial<QuestionPayload>) => setQ((p) => ({ ...p, ...patch, subjectId: "", topicId: "", subtopicId: "" }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (q.category === "class" ? !q.classId : !q.examId) er.scope = "Required";
    if (!q.subjectId) er.subjectId = "Required";
    if (!q.topicId) er.topicId = "Required";
    if (!q.subtopicId) er.subtopicId = "Required";
    if (q.text.trim().length < 10) er.text = "Write the full question (at least 10 characters).";
    KEYS.forEach((k) => !q.options[k].trim() && (er[`opt${k}`] = "Required"));
    if (new Set(KEYS.map((k) => q.options[k].trim().toLowerCase())).size < 4 && KEYS.every((k) => q.options[k].trim())) er.optA = "Options must be distinct.";
    if (!q.explanation.trim()) er.explanation = "Add an explanation students will see after submitting.";
    if (!(q.marks > 0)) er.marks = "Must be positive";
    setErrors(er);
    if (Object.keys(er).length === 0) onSubmit({ ...q, classId: q.category === "class" ? q.classId : null, examId: q.category === "entrance" ? q.examId : null });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="qf-cat" label="Category" value={q.category} onChange={(v) => setScope(v === "class" ? { category: "class", classId: catalog.classes[0]?.id ?? null, examId: null } : { category: "entrance", examId: catalog.exams[0]?.id ?? null, classId: null })}>
          <option value="class">Class-wise</option>
          <option value="entrance">Entrance exam</option>
        </Select>
        {q.category === "class" ? (
          <Select id="qf-class" label="Class" value={q.classId ?? ""} onChange={(v) => setScope({ classId: v })} error={errors.scope}>
            <option value="">Select class</option>
            {catalog.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.isActive ? "" : " (inactive)"}
              </option>
            ))}
          </Select>
        ) : (
          <Select id="qf-exam" label="Entrance exam" value={q.examId ?? ""} onChange={(v) => setScope({ examId: v })} error={errors.scope}>
            <option value="">Select exam</option>
            {catalog.exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.shortName}
                {e.isActive ? "" : " (inactive)"}
              </option>
            ))}
          </Select>
        )}
        <Select id="qf-subject" label="Subject" value={q.subjectId} onChange={(v) => setQ((p) => ({ ...p, subjectId: v, topicId: "", subtopicId: "" }))} error={errors.subjectId} disabled={!scopeSubjects.length}>
          <option value="">{scopeSubjects.length ? "Select subject" : "No subjects assigned"}</option>
          {scopeSubjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Select id="qf-topic" label="Topic" value={q.topicId} onChange={(v) => setQ((p) => ({ ...p, topicId: v, subtopicId: "" }))} error={errors.topicId} disabled={!topics.length}>
          <option value="">{q.subjectId && !topics.length ? "No topics yet" : "Select topic"}</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select id="qf-subtopic" label="Subtopic" value={q.subtopicId} onChange={(v) => set("subtopicId", v)} error={errors.subtopicId} disabled={!subtopics.length}>
          <option value="">{q.topicId && !subtopics.length ? "No subtopics yet" : "Select subtopic"}</option>
          {subtopics.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <Select id="qf-diff" label="Difficulty" value={q.difficulty} onChange={(v) => set("difficulty", v as QuestionPayload["difficulty"])}>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </Select>
      </div>

      <div>
        <label htmlFor="qf-text" className="mb-1.5 block text-sm font-medium text-navy-700">
          Question
        </label>
        <textarea id="qf-text" rows={3} value={q.text} onChange={(e) => set("text", e.target.value)} className={cn(area, errors.text ? bad : ok)} aria-invalid={!!errors.text} />
        {errors.text && <p className="mt-1.5 text-[13px] text-danger-600">{errors.text}</p>}
        <p className="mt-1.5 text-xs text-navy-500">
          Maths: put formulas between $ signs, e.g. <code className="rounded bg-navy-50 px-1">$\frac{"{a}{b}"}$</code>, <code className="rounded bg-navy-50 px-1">$x^2$</code>, <code className="rounded bg-navy-50 px-1">$\sqrt{"{2}"}$</code>. Works in options and the explanation too.
        </p>
        {q.text.includes("$") && (
          <div className="mt-2 rounded-xl bg-surface px-3.5 py-2.5 text-sm text-navy-800">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-navy-400">Preview</span> <RichText text={q.text} />
          </div>
        )}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-navy-700">Options — select the correct answer</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {KEYS.map((k) => (
            <div key={k} className={cn("flex items-center gap-2 rounded-xl border p-1.5 pl-3", q.correctOption === k ? "border-success-500/50 bg-success-50" : errors[`opt${k}`] ? "border-danger-500/60" : "border-navy-200")}>
              <input type="radio" name="correct" checked={q.correctOption === k} onChange={() => set("correctOption", k)} aria-label={`Mark option ${k} as correct`} className="h-4 w-4 text-success-600 focus:ring-success-500" />
              <span className="w-5 text-sm font-bold text-navy-500">{k}</span>
              <input value={q.options[k]} onChange={(e) => set("options", { ...q.options, [k]: e.target.value })} aria-label={`Option ${k}`} className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
            </div>
          ))}
        </div>
        {(errors.optA || errors.optB || errors.optC || errors.optD) && <p className="mt-1.5 text-[13px] text-danger-600">{errors.optA ?? "All four options are required."}</p>}
      </fieldset>

      <div>
        <label htmlFor="qf-exp" className="mb-1.5 block text-sm font-medium text-navy-700">
          Explanation
        </label>
        <textarea id="qf-exp" rows={2} value={q.explanation} onChange={(e) => set("explanation", e.target.value)} className={cn(area, errors.explanation ? bad : ok)} />
        {errors.explanation && <p className="mt-1.5 text-[13px] text-danger-600">{errors.explanation}</p>}
      </div>

      <div className="rounded-xl border border-navy-100 bg-surface/60">
        <button type="button" onClick={() => setShowHindi((s) => !s)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-navy-800" aria-expanded={showHindi}>
          <span>
            Hindi medium <span className="font-normal text-navy-500">(optional) — students who pick हिं in the test see this text</span>
          </span>
          <span className="text-xs text-navy-500">{q.textHi ? "Added" : showHindi ? "Hide" : "Add"}</span>
        </button>
        {showHindi && (
          <div translate="no" className="space-y-3 border-t border-navy-100 px-4 pb-4 pt-3">
            <textarea rows={3} value={q.textHi ?? ""} onChange={(e) => set("textHi", e.target.value)} placeholder="प्रश्न हिंदी में" aria-label="Question in Hindi" className={cn(area, ok)} />
            <div className="grid gap-3 sm:grid-cols-2">
              {KEYS.map((k) => (
                <label key={k} className="flex items-center gap-2 rounded-xl border border-navy-200 bg-white p-1.5 pl-3">
                  <span className="w-5 text-sm font-bold text-navy-500">{k}</span>
                  <input value={q.optionsHi?.[k] ?? ""} onChange={(e) => set("optionsHi", { ...q.optionsHi, [k]: e.target.value })} aria-label={`Option ${k} in Hindi`} placeholder={`विकल्प ${k}`} className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
                </label>
              ))}
            </div>
            <textarea rows={2} value={q.explanationHi ?? ""} onChange={(e) => set("explanationHi", e.target.value)} placeholder="व्याख्या हिंदी में" aria-label="Explanation in Hindi" className={cn(area, ok)} />
            <p className="text-xs text-navy-500">Leave a box empty to show the English text for that part.</p>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Marks" type="number" min={1} value={q.marks} onChange={(e) => set("marks", Number(e.target.value))} error={errors.marks} />
        <Select id="qf-status" label="Status" value={q.status} onChange={(v) => set("status", v as QuestionPayload["status"])}>
          <option value="draft">Draft</option>
          <option value="active">Active (used in tests)</option>
          <option value="retired">Retired</option>
        </Select>
        <Select id="qf-source" label="Source" value={q.source ?? "practice"} onChange={(v) => setQ((p) => ({ ...p, source: v as QuestionSource, year: v === "practice" ? null : p.year }))}>
          <option value="practice">Practice question</option>
          <option value="pyq">Previous year paper (PYQ)</option>
          <option value="ncert">NCERT</option>
          <option value="mock">Mock test</option>
        </Select>
        {q.source && q.source !== "practice" && (
          <Field label={q.source === "pyq" ? "Exam year" : "Year (optional)"} type="number" min={1990} max={2100} value={q.year ?? ""} onChange={(e) => set("year", e.target.value ? Number(e.target.value) : null)} error={errors.year} />
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-navy-100 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {initial ? "Save changes" : "Add question"}
        </Button>
      </div>
    </form>
  );
}
