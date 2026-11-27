"use client";

import { track } from "@/utils/tracker";
import { useSite } from "@/contexts/SiteContext";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Atom, BookOpen, ClipboardList, Dna, FileClock, FlaskConical, GraduationCap, Layers, Maximize, Microscope, PlayCircle, Sigma, Target, Timer, Trophy } from "lucide-react";
import type { CatalogItem, SelectionLabels, TestCategory, TestSelection } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";
import { catalogService } from "@/services/catalog.service";
import { testService } from "@/services/test.service";
import { testModeService, type TestModes } from "@/services/features.service";
import { subscriptionService } from "@/services/subscription.service";
import type { Subscription } from "@/types/subscription";
import { ApiError } from "@/types/api";
import { useToast } from "@/contexts/ToastContext";
import { accessToast } from "@/utils/testAccess";
import { enterFullscreen, exitFullscreen } from "@/utils/fullscreen";
import { formatMinutes as formatDuration } from "@/utils/format";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { SearchableSelect } from "@/components/common/SearchableSelect";
import { ErrorState, Skeleton } from "@/components/common/Feedback";
import { OptionCard } from "./OptionCard";
import { SelectionBreadcrumb } from "./SelectionBreadcrumb";
import { TestSummary } from "./TestSummary";

type StepKey = "class" | "board" | "exam" | "subject" | "mode" | "topic" | "subtopic";
type Field = "classId" | "boardId" | "examId" | "subjectId" | "mode" | "topicId" | "subtopicId";

const FIELD: Record<StepKey, Field> = { class: "classId", board: "boardId", exam: "examId", subject: "subjectId", mode: "mode", topic: "topicId", subtopic: "subtopicId" };
const LABEL_KEY: Record<StepKey, keyof SelectionLabels> = { class: "class", board: "board", exam: "exam", subject: "subject", mode: "mode", topic: "topic", subtopic: "subtopic" };
const STEP_TITLE: Record<StepKey, { title: string; hint: string }> = {
  class: { title: "Select your class", hint: "Questions follow your class syllabus." },
  board: { title: "Select your board", hint: "We align topics to your curriculum." },
  exam: { title: "Select an entrance exam", hint: "Questions follow the exam pattern." },
  subject: { title: "Select a subject", hint: "Choose what you want to practise." },
  mode: { title: "Select test type", hint: "One topic, a full-length mock test, an exam-pattern paper or a practice paper." },
  topic: { title: "Select a topic", hint: "Narrow it down to a chapter." },
  subtopic: { title: "Select a subtopic", hint: "The test focuses here first." },
};

const SUBJECT_ICON = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen } as const;

interface Opt extends CatalogItem {
  meta?: string;
  icon?: keyof typeof SUBJECT_ICON;
  /** Test type not available yet (e.g. not enough questions in this subject). */
  unavailable?: string;
  /** Needs a package the student doesn't have (practice papers). */
  locked?: string;
}

const MODE_ICON = { topic: Target, mock: Timer, pattern: ClipboardList, paper: FileClock } as const;

function stepsFor(c: TestCategory, mode?: TestSelection["mode"]): StepKey[] {
  const head: StepKey[] = c === "class" ? ["class", "board", "subject", "mode"] : ["exam", "subject", "mode"];
  // A full mock test or paper covers the whole subject: no topic or subtopic to pick.
  return mode === "mock" || mode === "pattern" || mode === "paper" ? head : [...head, "topic", "subtopic"];
}

/** The value of a step in a selection ("paper:3" for practice paper Set 3). */
function valueOf(step: StepKey, sel: TestSelection): string | undefined {
  if (step === "mode") return sel.mode === "paper" && sel.set ? `paper:${sel.set}` : sel.mode;
  return sel[FIELD[step] as Exclude<Field, "mode">];
}

/** Questions and minutes of the paper for the chosen test type. */
function configFor(base: TestSummaryConfig, sel: TestSelection, modes: TestModes | null): TestSummaryConfig {
  if (sel.mode === "mock" && modes) return { ...base, totalQuestions: modes.mock.questions, durationMinutes: modes.mock.minutes };
  if ((sel.mode === "pattern" || sel.mode === "paper") && modes) {
    const pool = sel.mode === "paper" ? (modes.papers?.questions ?? 0) : (modes.pattern?.questions ?? 0);
    const total = Math.min(base.totalQuestions, pool);
    return { ...base, totalQuestions: total, durationMinutes: Math.max(5, Math.ceil((base.durationMinutes * total) / Math.max(1, base.totalQuestions))) };
  }
  return base;
}

/** Practice papers come with the course's package; `papersOpen` false marks them locked (null = not known yet). */
async function modeOptions(sel: TestSelection, config: TestSummaryConfig | null, papersOpen: boolean | null = null): Promise<{ options: Opt[]; modes: TestModes }> {
  const r = await modeOptionsRaw(sel, config);
  if (papersOpen !== false) return r;
  const locked = "Practice papers come with your course package. Subscribe to unlock them.";
  return { ...r, options: r.options.map((o) => (o.id.startsWith("paper") && !o.unavailable ? { ...o, meta: `Subscribe to unlock · ${o.meta}`, locked } : o)) };
}

async function modeOptionsRaw(sel: TestSelection, config: TestSummaryConfig | null): Promise<{ options: Opt[]; modes: TestModes }> {
  const m = await testModeService.forSubject(sel.subjectId ?? "");
  const q = config?.totalQuestions ?? 50;
  const min = config?.durationMinutes ?? 60;
  const options: Opt[] = [
    { id: "topic", name: "Topic test", meta: `${q} questions · ${formatDuration(min)} · pick a topic and subtopic` },
    m.mock.available
      ? { id: "mock", name: "Full mock test", meta: `${m.mock.questions} questions · ${formatDuration(m.mock.minutes)} · all ${m.mock.topics} topics` }
      : { id: "mock", name: "Full mock test", meta: "Not enough questions in this subject yet", unavailable: "A full mock test needs more questions in this subject. Try a topic test for now." },
    // Exam-pattern paper: original questions in the board / exam pattern (not an official past paper).
    ...(m.pattern?.available
      ? [{ id: "pattern", name: "Exam-pattern paper", meta: `${Math.min(q, m.pattern.questions)} questions in the board / exam pattern · not an official past paper` }]
      : []),
    // Practice papers Set 1–N: fixed full-syllabus papers, the same for every student (not official past papers).
    ...(m.papers?.available
      ? Array.from({ length: m.papers.sets }, (_, i) => ({
          id: `paper:${i + 1}`,
          name: `Practice paper · Set ${i + 1}`,
          meta: `${m.papers!.questions} questions · ${formatDuration(Math.max(5, Math.ceil((min * m.papers!.questions) / Math.max(1, q))))} · full syllabus`,
        }))
      : []),
  ];
  return { options, modes: m };
}

async function loadOptions(step: StepKey, sel: TestSelection): Promise<Opt[]> {
  switch (step) {
    case "mode":
      return (await modeOptions(sel, null)).options;
    case "class":
      return (await catalogService.classes()).map((c) => ({ ...c, meta: c.description }));
    case "board":
      return (await catalogService.boards()).map((b) => ({ ...b, meta: b.description }));
    case "exam":
      return (await catalogService.exams()).map((e) => ({ ...e, name: e.shortName, meta: e.description }));
    case "subject":
      return (await catalogService.subjects(sel.category, (sel.category === "class" ? sel.classId : sel.examId) ?? "")).map((s) => ({ ...s, meta: `${s.topicCount} topics`, icon: s.icon }));
    case "topic":
      return (await catalogService.topics(sel.subjectId ?? "")).map((t) => ({ ...t, meta: `${t.subtopicCount} subtopics` }));
    case "subtopic":
      return (await catalogService.subtopics(sel.subjectId ?? "", sel.topicId ?? "")).map((s) => ({ ...s, meta: `${s.questionCount} questions in bank` }));
  }
}

interface Props {
  category: TestCategory;
  initial?: TestSelection | null;
  onChangeCategory: () => void;
}

export function ConfigWizard({ category, initial, onChangeCategory }: Props) {
  const { href } = useSite();
  const router = useRouter();
  const toast = useToast();
  // A deep link to a subtopic (e.g. a recommended test) is a topic test.
  const [sel, setSel] = useState<TestSelection>(() => ({ ...(initial ?? {}), category, mode: initial?.mode ?? (initial?.subtopicId ? "topic" : undefined) }));
  const steps = useMemo(() => stepsFor(category, sel.mode), [category, sel.mode]);
  const [modes, setModes] = useState<TestModes | null>(null);
  const [labels, setLabels] = useState<SelectionLabels>({ category: category === "class" ? "Classes" : "Entrance Exam" });
  const [stepIdx, setStepIdx] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [options, setOptions] = useState<Opt[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [touched, setTouched] = useState(false);
  const [config, setConfig] = useState<TestSummaryConfig | null>(null);
  const [starting, setStarting] = useState(false);
  const [inProgressId, setInProgressId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(!!initial);

  const step = steps[stepIdx] as StepKey;
  const value = valueOf(step, sel);

  // Practice papers are open only with a package for the chosen class / exam.
  const [activeSubs, setActiveSubs] = useState<Subscription[] | null>(null);
  useEffect(() => {
    subscriptionService.summary().then((s) => setActiveSubs(s.active)).catch(() => setActiveSubs(null));
  }, []);
  const courseId = category === "class" ? sel.classId : sel.examId;
  const papersOpen = activeSubs && courseId ? activeSubs.some((s) => (category === "class" ? s.classId === courseId : s.examId === courseId)) : null;

  // Rules depend on the course (the super admin can set them per class or exam).
  useEffect(() => {
    testService
      .config(category === "class" ? { classId: sel.classId } : { examId: sel.examId })
      .then(setConfig)
      .catch(() => setConfig({ totalQuestions: 50, durationMinutes: 60, marksPerQuestion: 4, negativeMarks: 1 }));
  }, [category, sel.classId, sel.examId]);

  /* Deep link (e.g. a recommended test): resolve labels for prefilled values, then jump ahead. */
  useEffect(() => {
    if (!initial) return;
    let cancelled = false;
    (async () => {
      const lbl: SelectionLabels = { category: category === "class" ? "Classes" : "Entrance Exam" };
      let reached = 0;
      const start: TestSelection = { ...initial, mode: initial.mode ?? (initial.subtopicId ? "topic" : undefined) };
      for (const [i, s] of steps.entries()) {
        const v = valueOf(s, start);
        if (!v) break;
        try {
          let opts: Opt[];
          if (s === "mode") {
            const r = await modeOptions(start, null);
            if (!cancelled) setModes(r.modes);
            opts = r.options;
          } else opts = await loadOptions(s, start);
          const hit = opts.find(
            (o) =>
              o.id === v ||
              (s === "class" && (String((o as any).level) === String(v) || o.name.toLowerCase() === `class ${v}`.toLowerCase())) ||
              (s === "board" && (o.name.toLowerCase() === String(v).toLowerCase() || (o as any).code?.toLowerCase() === String(v).toLowerCase())) ||
              (s === "exam" && (o.id === v || o.name.toLowerCase() === String(v).toLowerCase() || (o as any).shortName?.toLowerCase() === String(v).toLowerCase()))
          );
          if (!hit) break;
          lbl[LABEL_KEY[s]] = hit.name;
          if (s !== "mode") {
            start[FIELD[s] as Exclude<Field, "mode">] = hit.id;
          }
          reached = i + 1;
        } catch {
          break;
        }
      }
      if (cancelled) return;
      const clean: TestSelection = { category };
      steps.slice(0, reached).forEach((s) => {
        if (s === "mode") Object.assign(clean, { mode: start.mode, set: start.set });
        else clean[FIELD[s] as Exclude<Field, "mode">] = start[FIELD[s] as Exclude<Field, "mode">];
      });
      setSel(clean);
      setLabels(lbl);
      if (reached === steps.length) setShowSummary(true);
      setStepIdx(Math.min(reached, steps.length - 1));
      setResolving(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (showSummary || resolving) return;
    let cancelled = false;
    setOptions(null);
    setLoadErr(null);
    const load =
      step === "mode"
        ? modeOptions(sel, config, papersOpen).then((r) => {
            if (!cancelled) setModes(r.modes);
            return r.options;
          })
        : loadOptions(step, sel);
    load
      .then((o) => !cancelled && setOptions(o))
      .catch((e: unknown) => !cancelled && setLoadErr(e instanceof Error ? e.message : "Couldn’t load options."));
    return () => {
      cancelled = true;
    };
    // Reload only when the step or its parent choices change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, showSummary, resolving, nonce, sel.classId, sel.examId, sel.subjectId, sel.topicId, config, papersOpen]);

  const choose = (o: Opt) => {
    if (o.unavailable) {
      toast.info(`${o.name} isn’t available yet`, o.unavailable);
      return;
    }
    if (o.locked) {
      toast.info("Subscribe to unlock these papers", o.locked);
      router.push(href("/subscription"));
      return;
    }
    const idx = steps.indexOf(step);
    const next: TestSelection = { ...sel };
    if (step === "mode") {
      const [mode, extra] = o.id.split(":");
      next.mode = mode as TestSelection["mode"];
      // "paper:3" carries a practice paper set.
      next.set = mode === "paper" ? extra : undefined;
    } else next[FIELD[step] as Exclude<Field, "mode">] = o.id;
    const nextLabels: SelectionLabels = { ...labels, [LABEL_KEY[step]]: o.name };
    // Clear everything after the changed step (topic and subtopic too when the test type changes).
    const later = step === "mode" ? (["topic", "subtopic"] as StepKey[]) : steps.slice(idx + 1);
    later.forEach((s) => {
      if (s === "mode") {
        delete next.mode;
        delete next.set;
      } else delete next[FIELD[s] as Exclude<Field, "mode">];
      delete nextLabels[LABEL_KEY[s]];
    });
    setSel(next);
    setLabels(nextLabels);
    setTouched(false);
  };

  const goNext = () => {
    if (!value) {
      setTouched(true);
      return;
    }
    if (stepIdx === steps.length - 1) setShowSummary(true);
    else setStepIdx(stepIdx + 1);
    setTouched(false);
  };

  const goBack = () => {
    if (showSummary) return setShowSummary(false);
    if (stepIdx === 0) return onChangeCategory();
    setStepIdx(stepIdx - 1);
  };

  const jump = (key: string) => {
    if (key === "category") return onChangeCategory();
    const i = steps.indexOf(key as StepKey);
    if (i >= 0) {
      setShowSummary(false);
      setStepIdx(i);
    }
  };

  // No extra "Start this test?" popup: the student has just reviewed every choice on the summary.
  const start = async () => {
    // With the screen lock on, the test runs in full screen: enter it now, while we still have the click (browsers require one).
    if (config?.screenLock !== false) void enterFullscreen();
    setStarting(true);
    try {
      const attempt = await testService.start(sel);
      track({ category: "test", action: "start", status: "success", label: attempt.title, data: { attemptId: attempt.id, paidWith: attempt.access?.paidWith, freeLeft: attempt.access?.freeRemaining, ...attempt.labels } });
      if (attempt.access) {
        const m = accessToast(attempt.access);
        if (m.last) toast.warning(m.title, m.body);
        else toast.info(m.title, m.body, 6000);
      }
      router.push(href(`/test/${attempt.id}`));
    } catch (e) {
      setStarting(false);
      // Didn't start: leave full screen, except to resume the test already running.
      if (!(e instanceof ApiError && e.code === "attempt_in_progress")) exitFullscreen();
      if (e instanceof ApiError && e.code === "attempt_in_progress") setInProgressId(e.errors.attemptId?.[0] ?? null);
      else if (e instanceof ApiError && e.code === "subscription_required") {
        toast.error("Free tests used up", e.message);
        const planId = e.errors.planId?.[0];
        track({ category: "test", action: "blocked", status: "warning", label: "No free tests / package left", data: { planId } });
      router.push(planId ? `/subscription?plan=${planId}` : "/subscription");
      }
      else toast.error("Couldn’t start the test", e instanceof Error ? e.message : undefined);
    }
  };

  const crumbs = [
    { key: "category", label: "Category", value: labels.category },
    ...steps.map((s) => ({ key: s, label: STEP_TITLE[s].title.replace("Select ", "").replace(/^(your|a|an) /, ""), value: labels[LABEL_KEY[s]] })),
  ];
  const useSearch = (options?.length ?? 0) > 6;
  const progress = showSummary ? 100 : ((stepIdx + (value ? 1 : 0)) / steps.length) * 100;

  return (
    <div>
      <div className="rounded-2xl border border-navy-100 bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <SelectionBreadcrumb crumbs={crumbs} activeKey={showSummary ? undefined : step} onJump={jump} />
        </div>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-navy-100">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-navy-900 to-accent-400" animate={{ width: `${progress}%` }} transition={{ type: "spring", stiffness: 120, damping: 22 }} />
        </div>
      </div>

      <div className="mt-6">
        <AnimatePresence mode="wait">
          {resolving ? (
            <motion.div key="resolving" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-[74px] rounded-2xl" />
              ))}
            </motion.div>
          ) : showSummary ? (
            <motion.div key="summary" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}>
              <div className="mb-5">
                <h2 className="text-lg font-bold text-navy-900">Review and start</h2>
                <p className="text-sm text-navy-500">Check your selection. The clock starts when you press Start Test.</p>
              </div>
              {config && <TestSummary labels={labels} config={configFor(config, sel, modes)} />}
            </motion.div>
          ) : (
            <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
              <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">
                    Step {stepIdx + 1} of {steps.length}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-navy-900">{STEP_TITLE[step].title}</h2>
                  <p className="text-sm text-navy-500">{STEP_TITLE[step].hint}</p>
                </div>
                {useSearch && options && (
                  <div className="sm:w-72">
                    <SearchableSelect label="Search" options={options.map((o) => ({ value: o.id, label: o.name, description: o.meta }))} value={value} onChange={(v) => { const o = options.find((x) => x.id === v); if (o) choose(o); }} placeholder={`Search ${step}s…`} />
                  </div>
                )}
              </div>
              {loadErr ? (
                <ErrorState message={loadErr} onRetry={() => setNonce((n) => n + 1)} />
              ) : !options ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-[74px] rounded-2xl" />
                  ))}
                </div>
              ) : options.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-navy-200 p-8 text-center text-sm text-navy-500">Nothing available here yet. Go back and pick something else.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {options.map((o, i) => {
                    const Icon = o.icon ? SUBJECT_ICON[o.icon] : step === "mode" ? MODE_ICON[o.id.split(":")[0] as keyof typeof MODE_ICON] : step === "class" ? GraduationCap : step === "exam" ? Trophy : Layers;
                    return <OptionCard key={o.id} index={i} selected={value === o.id} onClick={() => choose(o)} title={o.name} description={o.meta} icon={<Icon className="h-5 w-5" />} muted={!!o.unavailable} />;
                  })}
                </div>
              )}
              {touched && !value && (
                <p role="alert" className="mt-4 text-sm font-medium text-danger-600">
                  Please make a selection to continue.
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* The screen-lock rules the super admin set for this course. */}
      {showSummary && config?.screenLock !== false && (
        <p className="mt-6 flex items-start gap-2 rounded-2xl border border-accent-200 bg-accent-50/60 px-4 py-3 text-sm text-navy-700">
          <Maximize className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" />
          {(config?.maxWarnings ?? 3) > 0 ? (
            <span>
              The test opens in <b>full screen</b>. Switching to another tab or app, or exiting full screen, gives a warning. After{" "}
              <b>
                {config?.maxWarnings ?? 3} {(config?.maxWarnings ?? 3) === 1 ? "warning" : "warnings"}
              </b>
              , doing it again <b>submits your test automatically</b>.
            </span>
          ) : (
            <span>
              The test opens in <b>full screen</b>. Switching to another tab or app, or exiting full screen, <b>submits your test straight away</b>.
            </span>
          )}
        </p>
      )}

      <div className="sticky bottom-0 -mx-4 mt-8 flex items-center justify-between gap-3 border-t border-navy-100 bg-surface/90 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
        <Button variant="outline" onClick={goBack} leftIcon={<ArrowLeft className="h-4 w-4" />} disabled={starting}>
          Back
        </Button>
        {showSummary ? (
          <Button variant="accent" size="lg" onClick={start} loading={starting} leftIcon={<PlayCircle className="h-5 w-5" />} className="font-bold">
            Start Test
          </Button>
        ) : (
          <Button onClick={goNext} rightIcon={<ArrowRight className="h-4 w-4" />} disabled={resolving}>
            {stepIdx === steps.length - 1 ? "Review" : "Next"}
          </Button>
        )}
      </div>

      <Modal
        open={!!inProgressId}
        onClose={() => setInProgressId(null)}
        title="You already have a test in progress"
        description="Only one test can run at a time. Resume it, or finish it before starting a new one."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setInProgressId(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                void enterFullscreen();
                router.push(href(`/test/${inProgressId}`));
              }}
            >
              Resume test
            </Button>
          </>
        }
      />
    </div>
  );
}
