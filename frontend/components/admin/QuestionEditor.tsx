"use client";

import { Children, isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Eye, Info, Languages, ListPlus, Lock, Plus, Route, Save, ShieldAlert, Shuffle, Target, X } from "lucide-react";
import type { AdminCatalog, AdminQuestion, QuestionPayload, QuestionSource, QuestionTypeItem } from "@/types/admin";
import { MAX_OPTIONS, MIN_OPTIONS, OPTION_KEYS } from "@/types/test";
import type { AdminTestRules, AnswerState, AttemptQuestion, OptionKey } from "@/types/test";
import type { ReviewedQuestion } from "@/types/result";
import { ApiError } from "@/types/api";
import { adminService, DEFAULT_QUESTION_TYPES } from "@/services/admin.service";
import { formatKeys, hasKey, normaliseKeys, toggleKey } from "@/utils/answerKeys";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { useToast } from "@/contexts/ToastContext";
import { Button } from "@/components/common/Button";
import { SelectMenu } from "@/components/common/SelectMenu";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { RichEditor } from "@/components/editor/RichEditor";
import { htmlImageSrcs, htmlPlain, plainToHtml } from "@/components/editor/html";
import { QuestionView } from "@/components/test/QuestionView";
import { ReviewQuestion } from "@/components/results/ReviewQuestion";
import { can } from "@/utils/rbac";
import { cn } from "@/utils/cn";

/** A new question starts with four options; it can have 2 to 6. */
const DEFAULT_OPTIONS = 4;
const keysFor = (count: number): OptionKey[] => OPTION_KEYS.slice(0, count);
const blankOptions = (): Record<OptionKey, string> => Object.fromEntries(OPTION_KEYS.map((k) => [k, ""])) as Record<OptionKey, string>;
const select = "h-11 w-full rounded-xl border bg-white px-3 text-[15px] focus:outline-none focus:ring-4 disabled:bg-navy-50 disabled:text-navy-400";
const okBorder = "border-navy-200 focus:border-primary-400 focus:ring-primary-100";
const badBorder = "border-danger-500/70 focus:ring-danger-50";
const area = "w-full rounded-xl border border-navy-200 bg-white px-3.5 py-2.5 text-[15px] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100";

/** The course, topic and settings: kept for "Save & Add Next". */
interface Setup {
  /** Question type key: single_correct | multiple_correct. */
  type: string;
  category: "class" | "entrance";
  classId: string | null;
  examId: string | null;
  subjectId: string;
  topicId: string;
  difficulty: QuestionPayload["difficulty"];
  marks: number;
  status: QuestionPayload["status"];
  source: QuestionSource;
  year: number | null;
}

interface Content {
  textHtml: string;
  /** How many options the question has (2 to 6): A, B, C… Letters past it are empty. */
  optionCount: number;
  optionsHtml: Record<OptionKey, string>;
  /** "B", or every correct option of a multiple-correct question ("AC"); "" = none ticked yet. */
  correctOption: string;
  explanationHtml: string;
  textHi: string;
  optionsHi: Record<OptionKey, string>;
  explanationHi: string;
}

const EMPTY_CONTENT: Content = {
  textHtml: "",
  optionCount: DEFAULT_OPTIONS,
  optionsHtml: blankOptions(),
  correctOption: "A",
  explanationHtml: "",
  textHi: "",
  optionsHi: blankOptions(),
  explanationHi: "",
};

/**
 * Removes one option: the ones after it move up a letter (with their Hindi text), and the correct
 * answer follows them (C correct, B removed → B correct). A removed correct option is no longer ticked.
 */
function removeOption(c: Content, key: OptionKey): Content {
  const at = OPTION_KEYS.indexOf(key);
  const shift = (r: Record<OptionKey, string>) => {
    const vals = keysFor(c.optionCount).map((k) => r[k]);
    vals.splice(at, 1);
    return Object.fromEntries(OPTION_KEYS.map((k, i) => [k, vals[i] ?? ""])) as Record<OptionKey, string>;
  };
  const correct = (normaliseKeys(c.correctOption) ?? "")
    .split("")
    .map((k) => OPTION_KEYS.indexOf(k as OptionKey))
    .filter((i) => i !== at)
    .map((i) => OPTION_KEYS[i > at ? i - 1 : i])
    .join("");
  return { ...c, optionCount: c.optionCount - 1, optionsHtml: shift(c.optionsHtml), optionsHi: shift(c.optionsHi), correctOption: correct };
}

const SINGLE = "single_correct";

const SETUP_KEYS = ["type", "category", "classId", "examId", "subjectId", "topicId", "difficulty", "marks", "status", "source", "year"] as const;

/** Settings carried in the address by "Save & Add Next" after an edit (…/questions/new?subjectId=…). */
export function setupToQuery(s: Setup): string {
  const q = new URLSearchParams();
  SETUP_KEYS.forEach((k) => s[k] !== null && s[k] !== "" && q.set(k, String(s[k])));
  return q.toString();
}

function setupFrom(q: AdminQuestion | undefined, catalog: AdminCatalog): Setup {
  if (q) {
    return {
      type: q.type ?? SINGLE,
      category: q.category,
      classId: q.classId ?? null,
      examId: q.examId ?? null,
      subjectId: q.subjectId ?? "",
      topicId: q.topicId ?? "",
      difficulty: q.difficulty,
      marks: q.marks,
      status: q.status === "draft" ? "draft" : "review",
      source: q.source ?? "practice",
      year: q.year ?? null,
    };
  }
  const fresh: Setup = { type: SINGLE, category: "class", classId: catalog.classes[0]?.id ?? null, examId: null, subjectId: "", topicId: "", difficulty: "medium", marks: 4, status: "review", source: "practice", year: null };
  if (typeof window === "undefined") return fresh;
  const p = new URLSearchParams(window.location.search);
  if (!p.get("category")) return fresh;
  const category = p.get("category") === "entrance" ? "entrance" : "class";
  return {
    type: p.get("type") || SINGLE,
    category,
    classId: category === "class" ? p.get("classId") : null,
    examId: category === "entrance" ? p.get("examId") : null,
    subjectId: p.get("subjectId") ?? "",
    topicId: p.get("topicId") ?? "",
    difficulty: (["easy", "medium", "hard"].includes(p.get("difficulty") ?? "") ? p.get("difficulty") : "medium") as Setup["difficulty"],
    marks: Number(p.get("marks")) || 4,
    status: p.get("status") === "draft" ? "draft" : "review",
    source: (["practice", "pyq", "ncert", "mock"].includes(p.get("source") ?? "") ? p.get("source") : "practice") as QuestionSource,
    year: Number(p.get("year")) || null,
  };
}

function contentFrom(q: AdminQuestion | undefined): Content {
  if (!q) return EMPTY_CONTENT;
  const count = Math.min(MAX_OPTIONS, Math.max(MIN_OPTIONS, OPTION_KEYS.filter((k) => q.options[k] !== undefined).length || DEFAULT_OPTIONS));
  const has = (k: OptionKey) => OPTION_KEYS.indexOf(k) < count;
  // Questions written before the rich editor: plain text and separate pictures become editor HTML.
  return {
    textHtml: q.textHtml ?? plainToHtml(q.text, q.imageUrl),
    optionCount: count,
    optionsHtml: Object.fromEntries(OPTION_KEYS.map((k) => [k, has(k) ? (q.optionsHtml?.[k] ?? plainToHtml(q.options[k] ?? "", q.optionImages?.[k])) : ""])) as Record<OptionKey, string>,
    correctOption: q.correctOption,
    explanationHtml: q.explanationHtml ?? plainToHtml(q.explanation),
    textHi: q.textHi ?? "",
    optionsHi: Object.fromEntries(OPTION_KEYS.map((k) => [k, has(k) ? (q.optionsHi?.[k] ?? "") : ""])) as Record<OptionKey, string>,
    explanationHi: q.explanationHi ?? "",
  };
}

/** Same checks as the server, so mistakes show at once and next to the field. */
function validate(s: Setup, c: Content, type: QuestionTypeItem): Record<string, string> {
  const er: Record<string, string> = {};
  const keys = keysFor(c.optionCount);
  const ticked = (normaliseKeys(c.correctOption) ?? "").length;
  // A multiple-correct question can't have more correct options than it has options.
  const maxCorrect = Math.min(type.maxCorrect, keys.length);
  if (type.multiple ? ticked < type.minCorrect || ticked > maxCorrect : ticked !== 1) {
    er.correctOption = type.multiple ? `Tick ${type.minCorrect} to ${maxCorrect} correct options for a ${type.shortName.toLowerCase()} question.` : "Choose exactly one correct option.";
  }
  if (s.category === "class" ? !s.classId : !s.examId) er.scope = s.category === "class" ? "Select the class." : "Select the entrance exam.";
  if (!s.subjectId) er.subjectId = "Select the subject.";
  if (!s.topicId) er.topicId = "Select the topic.";
  const qText = htmlPlain(c.textHtml);
  const qImage = htmlImageSrcs(c.textHtml).length > 0;
  if (!qText && !qImage) er.text = "Write the question, or add an image to it.";
  else if (!qImage && qText.length < 10) er.text = "Write the full question (at least 10 characters).";
  const seen = new Map<string, OptionKey>();
  keys.forEach((k) => {
    const text = htmlPlain(c.optionsHtml[k]);
    const imgs = htmlImageSrcs(c.optionsHtml[k]);
    if (!text && !imgs.length) er[`opt${k}`] = `Write option ${k} or add an image to it.`;
    else {
      const key = `${text.toLowerCase()}|${imgs.join(",")}`;
      if (seen.has(key)) er.optDup = `Options ${seen.get(key)} and ${k} are the same. The options must all be different.`;
      else seen.set(key, k);
    }
  });
  if (!Number.isInteger(s.marks) || s.marks < 1 || s.marks > 20) er.marks = "Marks must be a whole number from 1 to 20.";
  if (s.source === "pyq" && s.year !== null && (s.year < 1990 || s.year > 2100)) er.year = "Enter a year between 1990 and 2100.";
  return er;
}

/** Server validation keys → the fields on this page. */
function fieldOf(key: string): string {
  if (key === "text" || key === "textHtml") return "text";
  const opt = key.match(/^options(?:Html)?\.([A-F])$/);
  if (opt) return `opt${opt[1]}`;
  if (key === "options") return "optDup";
  if (key === "classId" || key === "examId") return "scope";
  return key;
}

function Section({ n, title, hint, aside, children, id }: { n: number; title: string; hint?: ReactNode; aside?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-navy-900 text-xs font-bold text-white">{n}</span>
          <div>
            <h2 className="font-display text-[15px] font-bold text-navy-900">{title}</h2>
            {hint && <p className="mt-0.5 text-xs text-navy-500">{hint}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SelectField({ id, label, value, onChange, error, disabled, hint, children }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean; hint?: string; children: ReactNode }) {
  const options = Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string; children?: ReactNode }>(child) || child.type !== "option") return [];
    const text = Children.toArray(child.props.children)
      .map((part) => (typeof part === "string" || typeof part === "number" ? String(part) : ""))
      .join("")
      .trim();
    return [{ value: String(child.props.value ?? ""), label: text }];
  });
  return (
    <div id={id}>
      <span className="mb-1.5 block text-sm font-medium text-navy-700">{label}</span>
      <SelectMenu
        value={value}
        onChange={(v) => {
          if (!disabled) onChange(v);
        }}
        ariaLabel={label}
        className={cn("w-full", disabled && "pointer-events-none opacity-60")}
        buttonClassName={cn("h-11 rounded-xl font-normal text-[15px]", error ? "border-danger-500/70" : "border-navy-200")}
        options={options}
      />
      {error ? <p className="mt-1.5 text-[13px] text-danger-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-navy-500">{hint}</p> : null}
    </div>
  );
}

/** The status a question keeps when a reviewer corrects it. */
const STATUS_LABEL: Record<string, string> = { active: "Published", review: "Waiting for review", rejected: "Sent back", draft: "Draft", retired: "Inactive" };

const Err = ({ children }: { children?: string }) => (children ? <p className="mt-1.5 text-[13px] text-danger-600">{children}</p> : null);

/**
 * Full-page question editor (Question bank → Add / Edit question). Rich text with formulas, tables and
 * images for the question, each option and the solution; the settings on the side; a live preview of
 * the student's screen. Images upload when they are inserted; the question saves with Save.
 */
export function QuestionEditor({ catalog, initial, mode = "bank" }: { catalog: AdminCatalog; initial?: AdminQuestion; mode?: "bank" | "review" }) {
  const router = useRouter();
  const toast = useToast();
  const { href } = useSite();
  const { user } = useAuth();
  // A reviewer correcting a question (not used in a test yet): it keeps its status; back to the review list after.
  const asReviewer = mode === "review" && !!initial;
  const listUrl = asReviewer ? href("/review") : href("/questions/all");

  const [setup, setSetup] = useState<Setup>(() => setupFrom(initial, catalog));
  const [content, setContent] = useState<Content>(() => contentFrom(initial));
  const [editorKey, setEditorKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<"save" | "next" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [showHindi, setShowHindi] = useState(() => !!initial?.textHi);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [tryAnswer, setTryAnswer] = useState<string | null>(null);
  const [rules, setRules] = useState<AdminTestRules | null>(null);
  const [types, setTypes] = useState<QuestionTypeItem[]>(DEFAULT_QUESTION_TYPES);
  // Bumped when options move (one removed), so the option editors show their new text.
  const [optionsKey, setOptionsKey] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const keys = keysFor(content.optionCount);
  // Students' past answers refer to a used question's options, so their number is fixed (the server checks it too).
  const countLocked = !!initial?.usage?.locked;

  const patchSetup = (p: Partial<Setup>) => {
    setSetup((s) => ({ ...s, ...p }));
    setDirty(true);
  };
  const patchContent = (p: Partial<Content>) => {
    setContent((c) => ({ ...c, ...p }));
    setDirty(true);
  };
  const clearError = (...names: string[]) => setErrors((e) => (names.some((k) => e[k]) ? Object.fromEntries(Object.entries(e).filter(([k]) => !names.includes(k))) : e));

  const addOption = () => {
    if (countLocked || content.optionCount >= MAX_OPTIONS) return;
    patchContent({ optionCount: content.optionCount + 1 });
    clearError("optDup");
  };
  const deleteOption = (k: OptionKey) => {
    if (countLocked || content.optionCount <= MIN_OPTIONS) return;
    setContent((c) => removeOption(c, k));
    setDirty(true);
    setOptionsKey((n) => n + 1);
    setTryAnswer(null);
    // Option errors are by letter, and the letters moved: they show again on the next save.
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([n]) => !n.startsWith("opt") && n !== "correctOption")));
  };

  // Negative marks are set per course in Test settings (not per question): shown here for reference.
  useEffect(() => {
    if (!can(user, "test_settings")) return;
    adminService
      .testRules()
      .then(setRules)
      .catch(() => undefined);
  }, [user?.role]);

  // The question types (Settings → Question Types): which are switched on, and how many options may be correct.
  useEffect(() => {
    adminService
      .questionTypes()
      .then((t) => t.length && setTypes(t))
      .catch(() => undefined);
  }, []);
  const typeInfo = types.find((t) => t.value === setup.type) ?? types[0] ?? DEFAULT_QUESTION_TYPES[0]!;
  // Switched-off types are not offered, except the one this question already has.
  const typeChoices = types.filter((t) => t.active || t.value === initial?.type);
  const changeType = (value: string) => {
    const next = types.find((t) => t.value === value);
    if (!next || value === setup.type) return;
    patchSetup({ type: value });
    // Single correct keeps one ticked option (the first); multiple correct starts from the current one.
    if (!next.multiple) patchContent({ correctOption: (normaliseKeys(content.correctOption) ?? "A").charAt(0) });
    setTryAnswer(null);
    clearError("type", "correctOption");
  };

  // Leaving with unsaved changes asks first (closing the tab or reloading).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Cascade: class / exam → its subjects → topics.
  const scopeSubjects = useMemo(() => {
    const ids = setup.category === "class" ? catalog.classes.find((c) => c.id === setup.classId)?.subjectIds : catalog.exams.find((e) => e.id === setup.examId)?.subjectIds;
    return catalog.subjects.filter((s) => ids?.includes(s.id));
  }, [catalog, setup.category, setup.classId, setup.examId]);
  const subject = scopeSubjects.find((s) => s.id === setup.subjectId);
  const topics = subject?.topics ?? [];
  const topic = topics.find((t) => t.id === setup.topicId);
  const courseName = setup.category === "class" ? catalog.classes.find((c) => c.id === setup.classId)?.name : catalog.exams.find((e) => e.id === setup.examId)?.shortName;

  const negativeMarks = useMemo(() => {
    if (!rules) return null;
    const id = setup.category === "class" ? setup.classId : setup.examId;
    const course = rules.courses?.find((c) => c.type === (setup.category === "class" ? "class" : "exam") && c.id === id);
    return course?.override?.negativeMarks ?? rules.negativeMarks;
  }, [rules, setup.category, setup.classId, setup.examId]);

  /** The question as the student's test screen gets it. */
  const asAttempt: AttemptQuestion = useMemo(
    () => ({
      id: "preview",
      number: 1,
      text: htmlPlain(content.textHtml),
      textHtml: content.textHtml || null,
      textHi: content.textHi || null,
      imageUrl: null,
      options: keysFor(content.optionCount).map((k) => ({ key: k, text: htmlPlain(content.optionsHtml[k]), html: content.optionsHtml[k] || null, textHi: content.optionsHi[k] || null })),
      marks: setup.marks,
      topic: topic?.name ?? "",
      difficulty: setup.difficulty,
      multiple: typeInfo.multiple,
    }),
    [content, setup.marks, setup.difficulty, topic?.name, typeInfo.multiple],
  );
  const correctKeys = normaliseKeys(content.correctOption) ?? "";
  const asReview: ReviewedQuestion = {
    ...asAttempt,
    type: typeInfo.value,
    selected: correctKeys || null,
    correctOption: correctKeys,
    score: correctKeys ? setup.marks : null,
    explanation: htmlPlain(content.explanationHtml),
    explanationHtml: content.explanationHtml || null,
    explanationHi: content.explanationHi || null,
    timeSpent: 0,
  };
  const answer: AnswerState = { questionId: "preview", selected: tryAnswer, markedForReview: false, visited: true, timeSpent: 0 };

  const payload = (): QuestionPayload => ({
    category: setup.category,
    classId: setup.category === "class" ? setup.classId : null,
    examId: setup.category === "entrance" ? setup.examId : null,
    subjectId: setup.subjectId,
    topicId: setup.topicId,
    difficulty: setup.difficulty,
    marks: setup.marks,
    status: setup.status,
    source: setup.source,
    year: setup.source === "pyq" ? setup.year : null,
    text: htmlPlain(content.textHtml),
    textHtml: content.textHtml || null,
    // Only the letters the question has: the server removes any option left out.
    options: Object.fromEntries(keys.map((k) => [k, htmlPlain(content.optionsHtml[k])])),
    optionsHtml: Object.fromEntries(keys.map((k) => [k, content.optionsHtml[k] || null])),
    type: setup.type,
    correctOption: correctKeys,
    explanation: htmlPlain(content.explanationHtml),
    explanationHtml: content.explanationHtml || null,
    textHi: content.textHi.trim() || null,
    optionsHi: Object.fromEntries(keys.map((k) => [k, content.optionsHi[k].trim() || null])),
    explanationHi: content.explanationHi.trim() || null,
  });

  const showFirstError = (er: Record<string, string>) => {
    const first = ["type", "scope", "subjectId", "topicId", "text", ...keys.map((k) => `opt${k}`), "optDup", "correctOption", "marks", "year"].find((k) => er[k]);
    const target = first === "text" ? "q-question" : first?.startsWith("opt") || first === "correctOption" ? "q-options" : "q-settings";
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const save = async (next: boolean) => {
    const er = validate(setup, content, typeInfo);
    setErrors(er);
    if (Object.keys(er).length) {
      toast.error("Check the highlighted fields", "Some parts of the question need attention.");
      showFirstError(er);
      return;
    }
    setSaving(next ? "next" : "save");
    try {
      if (asReviewer && initial) {
        await adminService.reviewUpdateQuestion(initial.id, payload());
        setDirty(false);
        toast.success("Changes saved", initial.status === "active" ? "The question stays live with your changes." : "It keeps its place in the review list.");
        return router.push(listUrl);
      }
      await adminService.saveQuestion(payload(), initial?.id);
      setDirty(false);
      toast.success(
        setup.status === "review" ? "Sent for review" : initial ? "Question updated" : "Question saved",
        next ? "Now write the next one. The course, topic and settings are kept." : setup.status === "review" ? "It goes live once a reviewer publishes it." : "Saved as a draft.",
      );
      if (!next) return router.push(listUrl);
      if (initial) return router.push(`${href("/questions/new")}?${setupToQuery(setup)}`);
      // Same course, topic, settings and number of options; a blank question.
      setContent({ ...EMPTY_CONTENT, optionCount: content.optionCount });
      setEditorKey((k) => k + 1);
      setTryAnswer(null);
      setErrors({});
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        const mapped: Record<string, string> = {};
        Object.entries(e.errors).forEach(([k, msgs]) => (mapped[fieldOf(k)] ??= msgs[0]));
        setErrors(mapped);
        showFirstError(mapped);
      }
      toast.error("Couldn’t save the question", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(null);
    }
  };

  const cancel = () => (dirty ? setConfirmLeave(true) : router.push(listUrl));
  const setScope = (p: Partial<Setup>) => {
    patchSetup({ ...p, subjectId: "", topicId: "" });
    clearError("scope", "subjectId", "topicId");
  };
  const errorCount = Object.keys(errors).length;

  return (
    <div ref={top} className="scroll-mt-24">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <button type="button" onClick={cancel} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900">{initial ? "Edit question" : "Add question"}</h1>
          <p className="mt-1 text-sm text-navy-500">
            {initial ? (
              <>
                {initial.scope} · {initial.subject} · {initial.topic}
                {initial.stats.attempts ? ` · answered ${initial.stats.attempts.toLocaleString("en-IN")} times` : ""}
              </>
            ) : (
              "Write it once with formatting, formulas, tables and images. Students see it exactly as in the preview."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <span className="hidden rounded-full bg-warning-50 px-2.5 py-1 text-xs font-semibold text-warning-700 ring-1 ring-inset ring-warning-200 sm:inline">Unsaved changes</span>}
          <Button variant="outline" leftIcon={<Eye className="h-4 w-4" />} onClick={() => setPreviewOpen(true)}>
            Preview
          </Button>
        </div>
      </div>

      {!asReviewer && initial?.review?.note && initial.status !== "review" && (
        <div role="alert" className="mb-5 flex gap-3 rounded-2xl border border-danger-500/20 bg-danger-50 p-4 text-sm">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger-600" />
          <div>
            <p className="font-semibold text-danger-800">Sent back{initial.review.reviewedBy ? ` by ${initial.review.reviewedBy}` : ""} — what to fix</p>
            <p className="mt-1 whitespace-pre-line text-danger-700">{initial.review.note}</p>
            <p className="mt-2 text-xs text-danger-700/80">Fix it, then save with “Send for review”.</p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Settings: first on phones, at the side on wide screens */}
        <aside id="q-settings" className="scroll-mt-24 rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:p-5 xl:col-start-2 xl:row-start-1">
          <h2 className="font-display text-[15px] font-bold text-navy-900">Question settings</h2>
          <p className="mt-0.5 text-xs text-navy-500">Where students meet it, and how it is marked.</p>
          <div className="mt-4 space-y-4">
            <SelectField
              id="qe-type"
              label="Question type"
              value={setup.type}
              onChange={changeType}
              error={errors.type}
              hint={
                typeInfo.multiple
                  ? `2 to 6 options; ${typeInfo.minCorrect} to ${typeInfo.maxCorrect} of them are correct. Students tick every correct one.`
                  : "2 to 6 options; exactly one is correct."
              }
            >
              {typeChoices.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.name}
                  {t.active ? "" : " (switched off)"}
                </option>
              ))}
            </SelectField>

            <div>
              <span className="mb-1.5 block text-sm font-medium text-navy-700">Course type</span>
              <div role="radiogroup" aria-label="Course type" className="grid grid-cols-2 gap-1 rounded-xl border border-navy-200 bg-navy-50/60 p-1">
                {[
                  { v: "class" as const, label: "School class" },
                  { v: "entrance" as const, label: "Entrance exam" },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    role="radio"
                    aria-checked={setup.category === o.v}
                    onClick={() => setup.category !== o.v && setScope(o.v === "class" ? { category: "class", classId: catalog.classes[0]?.id ?? null, examId: null } : { category: "entrance", examId: catalog.exams[0]?.id ?? null, classId: null })}
                    className={cn("h-9 rounded-lg text-sm font-semibold transition", setup.category === o.v ? "bg-white text-navy-900 shadow-sm ring-1 ring-navy-200" : "text-navy-500 hover:text-navy-800")}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {setup.category === "class" ? (
              <SelectField id="qe-class" label="Class" value={setup.classId ?? ""} onChange={(v) => setScope({ classId: v || null })} error={errors.scope}>
                <option value="">Select class</option>
                {catalog.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.isActive ? "" : " (inactive)"}
                  </option>
                ))}
              </SelectField>
            ) : (
              <SelectField id="qe-exam" label="Entrance exam" value={setup.examId ?? ""} onChange={(v) => setScope({ examId: v || null })} error={errors.scope}>
                <option value="">Select exam</option>
                {catalog.exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.shortName}
                    {e.isActive ? "" : " (inactive)"}
                  </option>
                ))}
              </SelectField>
            )}
            <SelectField
              id="qe-subject"
              label="Subject"
              value={setup.subjectId}
              onChange={(v) => (patchSetup({ subjectId: v, topicId: "" }), clearError("subjectId", "topicId"))}
              error={errors.subjectId}
              disabled={!scopeSubjects.length}
            >
              <option value="">{scopeSubjects.length ? "Select subject" : "No subjects assigned"}</option>
              {scopeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="qe-topic"
              label="Topic / chapter"
              value={setup.topicId}
              onChange={(v) => (patchSetup({ topicId: v }), clearError("topicId"))}
              error={errors.topicId}
              disabled={!topics.length}
              hint="Chapters are the topics of the subject (Catalog)."
            >
              <option value="">{setup.subjectId && !topics.length ? "No topics yet" : "Select topic"}</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </SelectField>

            <div>
              <span className="mb-1.5 block text-sm font-medium text-navy-700">Difficulty</span>
              <div role="radiogroup" aria-label="Difficulty" className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { v: "easy", label: "Easy", on: "border-success-500 bg-success-50 text-success-700" },
                    { v: "medium", label: "Medium", on: "border-warning-500 bg-warning-50 text-warning-700" },
                    { v: "hard", label: "Hard", on: "border-danger-500 bg-danger-50 text-danger-700" },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.v}
                    type="button"
                    role="radio"
                    aria-checked={setup.difficulty === d.v}
                    onClick={() => patchSetup({ difficulty: d.v })}
                    className={cn("h-10 rounded-xl border text-sm font-semibold transition", setup.difficulty === d.v ? d.on : "border-navy-200 text-navy-600 hover:border-navy-300")}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Marks"
                type="number"
                min={1}
                max={20}
                step={1}
                value={Number.isNaN(setup.marks) ? "" : setup.marks}
                onChange={(e) => (patchSetup({ marks: e.target.value === "" ? Number.NaN : Number(e.target.value) }), clearError("marks"))}
                error={errors.marks}
              />
              <div>
                <span className="mb-1.5 block text-sm font-medium text-navy-700">Negative marks</span>
                <div className="flex h-11 items-center rounded-xl border border-navy-200 bg-navy-50 px-3 text-[15px] font-semibold tabular-nums text-navy-700" title="Set per course in Test settings">
                  {negativeMarks === null ? "Per test" : negativeMarks ? `−${negativeMarks}` : "None"}
                </div>
                <p className="mt-1.5 text-xs text-navy-500">
                  Set per course in{" "}
                  {can(user, "test_settings") ? (
                    <Link href={href("/test-settings")} className="whitespace-nowrap font-semibold text-royal-700 hover:underline">
                      Test settings
                    </Link>
                  ) : (
                    "Test settings"
                  )}
                  .
                </p>
              </div>
            </div>

            {asReviewer ? (
              <p className="rounded-xl bg-navy-50 px-3 py-2.5 text-[13px] text-navy-600 ring-1 ring-inset ring-navy-100">
                Status stays <b className="text-navy-800">{STATUS_LABEL[initial?.status ?? ""] ?? initial?.status}</b> — your correction is saved without another review.
              </p>
            ) : (
              <SelectField
                id="qe-status"
                label="When saved"
                value={setup.status}
                onChange={(v) => patchSetup({ status: v as Setup["status"] })}
                hint={
                  setup.status === "review"
                    ? `A reviewer checks it and publishes it; only then do students get it.${initial?.status === "active" ? " This live question leaves tests until the new version is published." : ""}`
                    : "Kept as a draft — not sent to the reviewer yet."
                }
              >
                <option value="review">Send for review</option>
                <option value="draft">Save as draft</option>
              </SelectField>
            )}
            <SelectField id="qe-source" label="Source" value={setup.source} onChange={(v) => patchSetup({ source: v as QuestionSource })}>
              <option value="practice">Practice question</option>
              <option value="pyq">Previous Year Question (PYQ)</option>
              <option value="ncert">NCERT</option>
              <option value="mock">Exam-pattern question (not an official paper)</option>
            </SelectField>
            {setup.source === "pyq" && (
              <Field
                label="Exam year"
                type="number"
                min={1990}
                max={2100}
                placeholder="e.g. 2024"
                value={setup.year ? String(setup.year) : ""}
                onChange={(e) => (patchSetup({ year: e.target.value ? Number(e.target.value) : null }), clearError("year"))}
                error={errors.year}
              />
            )}

            {subject && topic && (
              <div className="rounded-xl bg-surface px-4 py-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-navy-500">
                  <Route className="h-3.5 w-3.5" /> Students get this question in
                </p>
                <ul className="mt-2 space-y-1.5 text-[13px] text-navy-700">
                  <li className="flex flex-wrap items-center gap-1.5">
                    <Shuffle className="h-3.5 w-3.5 text-royal-600" /> <b className="text-navy-900">Practice test</b>
                    <span className="text-navy-500">{`${courseName ?? ""} › ${subject.name}`}</span>
                  </li>
                  <li className="flex flex-wrap items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 text-royal-600" /> <b className="text-navy-900">Topic test</b>
                    <span className="text-navy-500">{`${subject.name} › ${topic.name}`}</span>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </aside>

        {/* The question, its options and the solution */}
        <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <Section
            id="q-question"
            n={1}
            title="Question"
            hint={
              <>
                Bold, lists, tables, formulas (<b>Σ</b>) and images (<b>Image</b> button, or paste / drop a picture). Double-click a formula to change it.
              </>
            }
          >
            <RichEditor
              key={`q-${editorKey}`}
              value={content.textHtml}
              onChange={(html) => (patchContent({ textHtml: html }), clearError("text"))}
              label="Question"
              imageTarget="this question"
              placeholder="Write the question…"
              minHeight="11rem"
              invalid={!!errors.text}
            />
            <Err>{errors.text}</Err>
          </Section>

          <Section
            id="q-options"
            n={2}
            title="Answer options"
            hint={
              typeInfo.multiple
                ? `Tick every correct option (${typeInfo.minCorrect} to ${typeInfo.maxCorrect}) with the square boxes. Each option can have text, formulas and an image.`
                : "Select the correct answer with the round button. Each option can have text, formulas and an image."
            }
            aside={
              <span className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-semibold text-navy-600 ring-1 ring-inset ring-navy-100">
                {typeInfo.multiple ? `${keys.length} options · ${correctKeys.length || "none"} ticked correct` : `${keys.length} options · one correct`}
              </span>
            }
          >
            <div className="grid gap-4 lg:grid-cols-2">
              {keys.map((k) => {
                const correct = hasKey(correctKeys, k);
                return (
                  <div key={k} className={cn("rounded-2xl border p-3 transition", correct ? "border-success-500/70 bg-success-50/50 ring-1 ring-success-500/30" : errors[`opt${k}`] ? "border-danger-500/60" : "border-navy-200")}>
                    <div className="mb-2 flex items-center gap-1">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      {typeInfo.multiple ? (
                        <input
                          type="checkbox"
                          checked={correct}
                          onChange={() => (patchContent({ correctOption: toggleKey(correctKeys, k) ?? "" }), clearError("correctOption"))}
                          className="h-4 w-4 rounded border-navy-300 text-success-600 focus:ring-success-500"
                          aria-label={`Option ${k} is a correct answer`}
                        />
                      ) : (
                        <input
                          type="radio"
                          name="correct-option"
                          checked={correct}
                          onChange={() => (patchContent({ correctOption: k }), clearError("correctOption"))}
                          className="h-4 w-4 border-navy-300 text-success-600 focus:ring-success-500"
                          aria-label={`Option ${k} is the correct answer`}
                        />
                      )}
                      <span className={cn("grid h-7 w-7 place-items-center rounded-lg font-display text-sm font-bold", correct ? "bg-success-600 text-white" : "bg-navy-100 text-navy-700")}>{k}</span>
                      <span className="text-sm font-semibold text-navy-800">Option {k}</span>
                      {correct ? (
                        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-success-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                          <CheckCircle2 className="h-3 w-3" /> Correct
                        </span>
                      ) : (
                        <span className="ml-auto text-[11px] font-medium text-navy-400">Mark as correct</span>
                      )}
                    </label>
                    {!countLocked && keys.length > MIN_OPTIONS && (
                      <button
                        type="button"
                        onClick={() => deleteOption(k)}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-navy-400 transition hover:bg-danger-50 hover:text-danger-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger-200"
                        aria-label={`Remove option ${k}`}
                        title={`Remove option ${k}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    </div>
                    <RichEditor
                      key={`o-${k}-${editorKey}-${optionsKey}`}
                      variant="compact"
                      value={content.optionsHtml[k]}
                      onChange={(html) => (setContent((c) => ({ ...c, optionsHtml: { ...c.optionsHtml, [k]: html } })), setDirty(true), clearError(`opt${k}`, "optDup"))}
                      label={`Option ${k}`}
                      imageTarget={`option ${k}`}
                      placeholder={`Option ${k}`}
                      minHeight="3.5rem"
                      invalid={!!errors[`opt${k}`]}
                    />
                    <Err>{errors[`opt${k}`]}</Err>
                  </div>
                );
              })}
            </div>
            {countLocked ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-navy-50 px-3 py-2.5 text-[13px] text-navy-600 ring-1 ring-inset ring-navy-100">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                This question has already been used in a test, so it keeps its {keys.length} options. You can still change their text. For a different number of options, add it as a new question.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={addOption} disabled={keys.length >= MAX_OPTIONS}>
                  Add option {keys.length < MAX_OPTIONS ? OPTION_KEYS[keys.length] : ""}
                </Button>
                <span className="text-xs text-navy-500">
                  {keys.length >= MAX_OPTIONS ? `A question can have at most ${MAX_OPTIONS} options (A–F).` : `${MIN_OPTIONS} to ${MAX_OPTIONS} options (A–F). Remove one with ×; the ones after it move up.`}
                </span>
              </div>
            )}
            <Err>{errors.optDup}</Err>
            <Err>{errors.correctOption}</Err>
          </Section>

          <Section n={3} title="Explanation" hint="Optional. Students see it after submitting the test.">
            <RichEditor
              key={`e-${editorKey}`}
              value={content.explanationHtml}
              onChange={(html) => patchContent({ explanationHtml: html })}
              label="Explanation"
              imageTarget="the explanation"
              placeholder="Why the correct answer is right… (optional)"
              minHeight="7rem"
            />
          </Section>

          {/* Hindi medium (optional, plain text) */}
          <section className="rounded-2xl border border-navy-100 bg-white shadow-card">
            <button type="button" onClick={() => setShowHindi((s) => !s)} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5" aria-expanded={showHindi}>
              <span className="flex items-center gap-3">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-navy-100 text-navy-700">
                  <Languages className="h-4 w-4" />
                </span>
                <span>
                  <span className="block font-display text-[15px] font-bold text-navy-900">Hindi medium</span>
                  <span className="block text-xs text-navy-500">Optional — students who pick हिं in the test see this text (images stay the same).</span>
                </span>
              </span>
              <span className="text-xs font-semibold text-navy-500">{content.textHi ? "Added" : showHindi ? "Hide" : "Add"}</span>
            </button>
            {showHindi && (
              <div translate="no" className="space-y-3 border-t border-navy-100 px-4 pb-4 pt-3 sm:px-5">
                <textarea rows={3} value={content.textHi} onChange={(e) => patchContent({ textHi: e.target.value })} placeholder="प्रश्न हिंदी में" aria-label="Question in Hindi" className={area} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {keys.map((k) => (
                    <label key={k} className="flex items-center gap-2 rounded-xl border border-navy-200 bg-white p-1.5 pl-3">
                      <span className="w-5 text-sm font-bold text-navy-500">{k}</span>
                      <input
                        value={content.optionsHi[k]}
                        onChange={(e) => patchContent({ optionsHi: { ...content.optionsHi, [k]: e.target.value } })}
                        aria-label={`Option ${k} in Hindi`}
                        placeholder={`विकल्प ${k}`}
                        className="h-9 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                      />
                    </label>
                  ))}
                </div>
                <textarea rows={2} value={content.explanationHi} onChange={(e) => patchContent({ explanationHi: e.target.value })} placeholder="व्याख्या हिंदी में" aria-label="Explanation in Hindi" className={area} />
                <p className="text-xs text-navy-500">Formulas: write them between $ signs, e.g. $x^2$. Leave a box empty to show the English text for that part.</p>
              </div>
            )}
          </section>
        </div>

        {/* Live preview: the student's test screen */}
        <section aria-label="Student preview" className="rounded-2xl border border-navy-100 bg-white shadow-card xl:sticky xl:top-20 xl:col-start-2 xl:row-start-2">
          <div className="flex items-start justify-between gap-3 border-b border-navy-100 px-4 py-3">
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-bold text-navy-900">Student Preview</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-navy-500">See how students view this question. Click an option to verify.</p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-royal-700 transition hover:bg-royal-50"
            >
              <Eye className="h-3.5 w-3.5" /> Full view
            </button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto p-4">
            {content.textHtml || keys.some((k) => content.optionsHtml[k]) ? (
              <QuestionView question={asAttempt} answer={answer} onSelect={setTryAnswer} />
            ) : (
              <p className="rounded-xl bg-surface px-5 py-10 text-center text-sm leading-relaxed text-navy-500">
                Start typing your question and options to preview the student view here.
              </p>
            )}
            {tryAnswer && (
              <p className={cn("mt-3 rounded-lg px-3 py-2 text-xs font-semibold", tryAnswer === correctKeys ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>
                {typeInfo.multiple
                  ? tryAnswer === correctKeys
                    ? `Correct — options ${formatKeys(correctKeys)} match the marked answers.`
                    : `Not yet — the correct options are ${formatKeys(correctKeys) || "not ticked yet"}.`
                  : tryAnswer === correctKeys
                    ? `Correct — option ${correctKeys} matches the marked answer.`
                    : `Incorrect — option ${correctKeys} is marked as the correct answer.`}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Actions, always in reach */}
      <div className="sticky bottom-0 z-20 -mx-2.5 mt-6 border-t border-navy-100 bg-white/90 px-2.5 py-3 backdrop-blur sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
          {errorCount > 0 && (
            <p className="col-span-2 flex items-center gap-1.5 text-sm font-medium text-danger-600 sm:mr-auto">
              <Info className="h-4 w-4" /> {errorCount === 1 ? "1 field needs attention" : `${errorCount} fields need attention`}
            </p>
          )}
          <Button variant="ghost" onClick={cancel} disabled={!!saving}>
            Cancel
          </Button>
          <Button variant="outline" leftIcon={<Eye className="h-4 w-4" />} onClick={() => setPreviewOpen(true)} disabled={!!saving}>
            Preview
          </Button>
          {!asReviewer && (
            <Button variant="outline" leftIcon={<ListPlus className="h-4 w-4" />} onClick={() => void save(true)} loading={saving === "next"} disabled={!!saving}>
              Save &amp; Add Next
            </Button>
          )}
          <Button leftIcon={<Save className="h-4 w-4" />} onClick={() => void save(false)} loading={saving === "save"} disabled={!!saving}>
            {asReviewer ? "Save changes" : "Save Question"}
          </Button>
        </div>
      </div>

      {/* Full preview: in the test, and after submitting */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        size="lg"
        title="Question Preview"
        description="See how this question appears during the test and in the answer review after submission."
      >
        <div className="space-y-6">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-navy-400">During the test</p>
            <div className="rounded-2xl border border-navy-100 p-4 sm:p-5">
              <QuestionView question={asAttempt} answer={answer} onSelect={setTryAnswer} />
            </div>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Answer review (after submission)</p>
            <ReviewQuestion q={asReview} preview />
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        size="sm"
        title="Leave without saving?"
        description="Your changes to this question will be lost. Images you added stay uploaded but are not used."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmLeave(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDirty(false);
                setConfirmLeave(false);
                router.push(listUrl);
              }}
            >
              Discard changes
            </Button>
          </>
        }
      />
    </div>
  );
}
