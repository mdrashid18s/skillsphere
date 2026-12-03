"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Route, Shuffle, Target } from "lucide-react";
import type { AdminCatalog, AdminQuestion, QuestionPayload, QuestionSource } from "@/types/admin";
import type { OptionKey } from "@/types/test";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { cn } from "@/utils/cn";
import { RichText } from "@/components/common/RichText";
import { ImageDrop } from "./ImageDrop";

const KEYS: OptionKey[] = ["A", "B", "C", "D"];
const sel = "h-11 w-full rounded-xl border bg-white px-3 text-[15px] focus:outline-none focus:ring-4 disabled:bg-navy-50 disabled:text-navy-400";
const area = "w-full rounded-xl border bg-white px-3.5 py-2.5 text-[15px] focus:outline-none focus:ring-4";
const ok = "border-navy-200 focus:border-primary-400 focus:ring-primary-100";
const bad = "border-danger-500/70 focus:ring-danger-50";

/**
 * Images to change after the question is saved (they need its id):
 * a File to upload, "remove" to delete the saved one; keys left out stay as they are.
 */
export interface QuestionMedia {
  question?: File | "remove";
  options: Partial<Record<OptionKey, File | "remove">>;
}

function Select({ id, label, value, onChange, error, disabled, children }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean; children: ReactNode }) {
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

/** A numbered part of the form ("1 · Course and topic"). */
function Section({ n, title, hint, children, aside }: { n: number; title: string; hint?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-navy-100 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent-400 text-xs font-bold text-white">{n}</span>
          <div>
            <h3 className="font-display text-[15px] font-bold text-navy-900">{title}</h3>
            {hint && <p className="text-xs text-navy-500">{hint}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** "This question has an image" style tick. */
function Tick({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition", checked ? "border-accent-400 bg-accent-50" : "border-navy-200 bg-white hover:border-navy-300")}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-navy-300 text-accent-400 focus:ring-accent-400" />
      <span>
        <span className="block text-sm font-semibold text-navy-900">{label}</span>
        <span className="block text-xs text-navy-500">{hint}</span>
      </span>
    </label>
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
      difficulty: q.difficulty,
      text: q.text,
      options: { ...q.options },
      correctOption: q.correctOption,
      explanation: q.explanation,
      marks: q.marks,
      status: q.status,
      source: q.source ?? "practice",
      textHi: q.textHi ?? "",
      optionsHi: { A: q.optionsHi?.A ?? "", B: q.optionsHi?.B ?? "", C: q.optionsHi?.C ?? "", D: q.optionsHi?.D ?? "" },
      explanationHi: q.explanationHi ?? "",
    };
  }
  return {
    category: "class",
    classId: catalog.classes[0]?.id ?? null,
    examId: null,
    subjectId: "",
    topicId: "",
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

/**
 * Add / edit a question, in the order a student meets it: course → subject → topic,
 * then the question, its answer options and the solution. Images are optional and asked for first
 * with a tick ("This question has an image", "The options are images"); only then the drop boxes show.
 */
export function QuestionForm({
  initial,
  catalog,
  onSubmit,
  onCancel,
  saving,
}: {
  initial?: AdminQuestion;
  catalog: AdminCatalog;
  onSubmit: (q: QuestionPayload, media: QuestionMedia) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [q, setQ] = useState<QuestionPayload>(() => initialPayload(initial, catalog));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showHindi, setShowHindi] = useState(() => !!initial?.textHi);
  const set = <K extends keyof QuestionPayload>(k: K, v: QuestionPayload[K]) => setQ((p) => ({ ...p, [k]: v }));

  // Images: first a tick, then the drop boxes. Saved images can be replaced or removed.
  const [hasImage, setHasImage] = useState(() => !!initial?.imageUrl);
  const [qFile, setQFile] = useState<File | null>(null);
  const [qSaved, setQSaved] = useState<string | null>(initial?.imageUrl ?? null);
  const [optImages, setOptImages] = useState(() => KEYS.some((k) => !!initial?.optionImages?.[k]));
  const [optFiles, setOptFiles] = useState<Partial<Record<OptionKey, File>>>({});
  const [optSaved, setOptSaved] = useState<Partial<Record<OptionKey, string | null>>>(() => ({ ...(initial?.optionImages ?? {}) }));

  // Cascade: class/exam → its subjects → topics.
  const scopeSubjects = useMemo(() => {
    const ids = q.category === "class" ? catalog.classes.find((c) => c.id === q.classId)?.subjectIds : catalog.exams.find((e) => e.id === q.examId)?.subjectIds;
    return catalog.subjects.filter((s) => ids?.includes(s.id));
  }, [catalog, q.category, q.classId, q.examId]);
  const subject = scopeSubjects.find((s) => s.id === q.subjectId);
  const topics = subject?.topics ?? [];
  const topic = topics.find((t) => t.id === q.topicId);
  const courseName = q.category === "class" ? catalog.classes.find((c) => c.id === q.classId)?.name : catalog.exams.find((e) => e.id === q.examId)?.shortName;

  const setScope = (patch: Partial<QuestionPayload>) => setQ((p) => ({ ...p, ...patch, subjectId: "", topicId: "" }));

  const optionHasImage = (k: OptionKey) => !!optFiles[k] || !!optSaved[k];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (q.category === "class" ? !q.classId : !q.examId) er.scope = "Required";
    if (!q.subjectId) er.subjectId = "Required";
    if (!q.topicId) er.topicId = "Required";
    if (q.text.trim().length < 10) er.text = "Write the full question (at least 10 characters).";
    if (hasImage && !qFile && !qSaved) er.qImage = "Add the image, or untick “This question has an image”.";
    KEYS.forEach((k) => {
      const hasText = !!q.options[k].trim();
      if (optImages ? !hasText && !optionHasImage(k) : !hasText) er[`opt${k}`] = optImages ? "Add a picture or text" : "Required";
    });
    const written = KEYS.map((k) => q.options[k].trim().toLowerCase()).filter(Boolean);
    if (new Set(written).size < written.length) er.optDup = "The options must all be different.";
    if (!q.explanation.trim()) er.explanation = "Add an explanation students will see after submitting.";
    if (!(q.marks > 0)) er.marks = "Must be positive";
    setErrors(er);
    if (Object.keys(er).length) return;

    // What to upload / delete once the question is saved.
    const media: QuestionMedia = { options: {} };
    if (!hasImage && initial?.imageUrl) media.question = "remove";
    else if (hasImage && qFile) media.question = qFile;
    else if (hasImage && !qSaved && initial?.imageUrl) media.question = "remove";
    KEYS.forEach((k) => {
      const had = !!initial?.optionImages?.[k];
      if (!optImages) {
        if (had) media.options[k] = "remove";
      } else if (optFiles[k]) media.options[k] = optFiles[k];
      else if (had && !optSaved[k]) media.options[k] = "remove";
    });

    onSubmit({ ...q, optionImages: optImages, classId: q.category === "class" ? q.classId : null, examId: q.category === "entrance" ? q.examId : null }, media);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {/* 1 · Where students meet it: course → subject → topic (as in Start a test). */}
      <Section n={1} title="Course and topic" hint="Same order a student picks: course, subject, topic.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            id="qf-cat"
            label="Course type"
            value={q.category}
            onChange={(v) => setScope(v === "class" ? { category: "class", classId: catalog.classes[0]?.id ?? null, examId: null } : { category: "entrance", examId: catalog.exams[0]?.id ?? null, classId: null })}
          >
            <option value="class">School class</option>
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
          <Select id="qf-subject" label="Subject" value={q.subjectId} onChange={(v) => setQ((p) => ({ ...p, subjectId: v, topicId: "" }))} error={errors.subjectId} disabled={!scopeSubjects.length}>
            <option value="">{scopeSubjects.length ? "Select subject" : "No subjects assigned"}</option>
            {scopeSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select id="qf-topic" label="Topic" value={q.topicId} onChange={(v) => set("topicId", v)} error={errors.topicId} disabled={!topics.length}>
            <option value="">{q.subjectId && !topics.length ? "No topics yet" : "Select topic"}</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>

        {/* Which student tests will use it (the two test types). */}
        {subject && topic && (
          <div className="mt-4 rounded-xl bg-surface px-4 py-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-navy-500">
              <Route className="h-3.5 w-3.5" /> Students get this question in
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-navy-700">
              <li className="flex flex-wrap items-center gap-2">
                <Shuffle className="h-4 w-4 text-royal-600" /> <b className="text-navy-900">Practice test</b>
                <span className="text-navy-500">{`${courseName ?? ""} › ${subject.name} (whole subject)`}</span>
              </li>
              <li className="flex flex-wrap items-center gap-2">
                <Target className="h-4 w-4 text-royal-600" /> <b className="text-navy-900">Topic test</b>
                <span className="text-navy-500">{`${subject.name} › ${topic.name} (whole topic)`}</span>
              </li>
            </ul>
            <p className="mt-2 text-xs text-navy-500">Only questions marked Active are used in tests.</p>
          </div>
        )}
      </Section>

      {/* 2 · The question, and its image only if ticked. */}
      <Section n={2} title="Question">
        <textarea id="qf-text" rows={3} value={q.text} onChange={(e) => set("text", e.target.value)} placeholder="Write the question…" aria-label="Question" className={cn(area, errors.text ? bad : ok)} aria-invalid={!!errors.text} />
        {errors.text && <p className="mt-1.5 text-[13px] text-danger-600">{errors.text}</p>}
        <p className="mt-1.5 text-xs text-navy-500">
          Maths: put formulas between $ signs, e.g. <code className="rounded bg-navy-50 px-1">$\frac{"{a}{b}"}$</code>, <code className="rounded bg-navy-50 px-1">$x^2$</code>, <code className="rounded bg-navy-50 px-1">$\sqrt{"{2}"}$</code>. Works in options and the explanation too.
        </p>
        {q.text.includes("$") && (
          <div className="mt-2 rounded-xl bg-surface px-3.5 py-2.5 text-sm text-navy-800">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-navy-400">Preview</span> <RichText text={q.text} />
          </div>
        )}
        <div className="mt-4 space-y-3">
          <Tick checked={hasImage} onChange={setHasImage} label="This question has an image" hint="A diagram, graph, map or figure shown under the question." />
          {hasImage && (
            <ImageDrop
              file={qFile}
              savedUrl={qSaved}
              onFile={(f) => setQFile(f)}
              onRemove={() => {
                setQFile(null);
                setQSaved(null);
              }}
              label="Question image"
              error={errors.qImage}
            />
          )}
        </div>
      </Section>

      {/* 3 · Answer options: text, or pictures if ticked. */}
      <Section n={3} title="Answer options" hint="Select the correct answer with the round button.">
        <Tick checked={optImages} onChange={setOptImages} label="The options are images" hint="Each option can have a picture (text under it is optional)." />
        <div className={cn("mt-3 grid gap-3", "sm:grid-cols-2")}>
          {KEYS.map((k) => (
            <div key={k} className={cn("rounded-xl border p-2", q.correctOption === k ? "border-success-500/60 bg-success-50/60" : errors[`opt${k}`] ? "border-danger-500/60" : "border-navy-200")}>
              <div className="flex items-center gap-2 pl-1.5">
                <input type="radio" name="correct" checked={q.correctOption === k} onChange={() => set("correctOption", k)} aria-label={`Mark option ${k} as correct`} className="h-4 w-4 text-success-600 focus:ring-success-500" />
                <span className="w-5 text-sm font-bold text-navy-500">{k}</span>
                <input
                  value={q.options[k]}
                  onChange={(e) => set("options", { ...q.options, [k]: e.target.value })}
                  aria-label={`Option ${k}`}
                  placeholder={optImages ? "Caption (optional)" : `Option ${k}`}
                  className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                />
                {q.correctOption === k && <span className="shrink-0 rounded-full bg-success-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Correct</span>}
              </div>
              {optImages && (
                <div className="mt-2">
                  <ImageDrop
                    compact
                    file={optFiles[k] ?? null}
                    savedUrl={optSaved[k] ?? null}
                    onFile={(f) => setOptFiles((m) => ({ ...m, [k]: f }))}
                    onRemove={() => {
                      setOptFiles((m) => ({ ...m, [k]: undefined }));
                      setOptSaved((m) => ({ ...m, [k]: null }));
                    }}
                    label={`Option ${k} image`}
                  />
                </div>
              )}
              {errors[`opt${k}`] && <p className="mt-1 pl-1.5 text-[12px] text-danger-600">{errors[`opt${k}`]}</p>}
            </div>
          ))}
        </div>
        {errors.optDup && <p className="mt-1.5 text-[13px] text-danger-600">{errors.optDup}</p>}
      </Section>

      {/* 4 · Solution */}
      <Section n={4} title="Solution" hint="Students see it after submitting the test.">
        <textarea id="qf-exp" rows={2} value={q.explanation} onChange={(e) => set("explanation", e.target.value)} placeholder="Why the correct answer is right…" aria-label="Explanation" className={cn(area, errors.explanation ? bad : ok)} />
        {errors.explanation && <p className="mt-1.5 text-[13px] text-danger-600">{errors.explanation}</p>}
      </Section>

      {/* 5 · Hindi (optional) */}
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
            <p className="text-xs text-navy-500">Leave a box empty to show the English text for that part. Images are the same in both languages.</p>
          </div>
        )}
      </div>

      {/* 6 · Settings */}
      <Section n={5} title="Settings">
        <div className="grid gap-4 sm:grid-cols-4">
          <Select id="qf-diff" label="Difficulty" value={q.difficulty} onChange={(v) => set("difficulty", v as QuestionPayload["difficulty"])}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
          <Field label="Marks" type="number" min={1} value={q.marks} onChange={(e) => set("marks", Number(e.target.value))} error={errors.marks} />
          <Select id="qf-status" label="Status" value={q.status} onChange={(v) => set("status", v as QuestionPayload["status"])}>
            <option value="draft">Draft</option>
            <option value="active">Active (used in tests)</option>
            <option value="retired">Retired</option>
          </Select>
          <Select id="qf-source" label="Source" value={q.source ?? "practice"} onChange={(v) => setQ((p) => ({ ...p, source: v as QuestionSource }))}>
            <option value="practice">Practice question</option>
            <option value="ncert">NCERT</option>
            <option value="mock">Exam-pattern question (not an official paper)</option>
          </Select>
        </div>
      </Section>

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
