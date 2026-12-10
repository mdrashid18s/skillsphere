"use client";

import { track } from "@/utils/tracker";
import { useSite } from "@/contexts/SiteContext";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Atom, BookOpen, Dna, FlaskConical, Layers, Microscope, PlayCircle, Shuffle, Sigma, Target } from "lucide-react";
import type { CatalogItem, PracticeLevel, SelectionLabels, TestCategory, TestSelection } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";
import { catalogService } from "@/services/catalog.service";
import { testService } from "@/services/test.service";
import { testModeService, type TestModes } from "@/services/features.service";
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
import { TestBriefing } from "./TestBriefing";

/*
 * The course (class + board, or exam) comes from the student's profile, so it is never asked here.
 * The journey: test type → subject → topic (topic test only).
 * A practice test covers the whole subject at one level (easy / medium / hard), chosen from the student's marks by
 * the server — never asked here. A topic test covers one whole topic.
 */
type StepKey = "mode" | "subject" | "topic";
type Field = "subjectId" | "topicId";

const FIELD: Record<"subject" | "topic", Field> = { subject: "subjectId", topic: "topicId" };
const STEP_TITLE: Record<StepKey, { title: string; crumb: string; hint: string }> = {
  mode: { title: "Select test type", crumb: "Test Type", hint: "A practice test covers a whole subject; a topic test focuses on one topic." },
  subject: { title: "Select a subject", crumb: "Subject", hint: "Choose what you want to practise." },
  topic: { title: "Select a topic", crumb: "Topic", hint: "The whole topic: every question of it comes in the test." },
};

const SUBJECT_ICON = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen } as const;
const MODE_ICON = { topic: Target, practice: Shuffle } as const;
const LEVEL_NAME: Record<PracticeLevel, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const LEVELS: PracticeLevel[] = ["easy", "medium", "hard"];

interface Opt extends CatalogItem {
  meta?: string;
  icon?: keyof typeof SUBJECT_ICON;
}

export interface WizardCourse {
  category: TestCategory;
  id: string;
  name: string;
  /** Class courses: the board from the profile. */
  boardId?: string;
}

function stepsFor(mode?: TestSelection["mode"]): StepKey[] {
  if (mode === "practice") return ["mode", "subject"];
  return ["mode", "subject", "topic"];
}

function valueOf(step: StepKey, sel: TestSelection): string | undefined {
  if (step === "mode") return sel.mode;
  return sel[FIELD[step]];
}

/** Remove a step's choice from the selection and labels. */
function clearStep(step: StepKey, sel: TestSelection, labels: SelectionLabels) {
  if (step !== "mode") delete sel[FIELD[step]];
  delete labels[step];
}

/**
 * The practice level the server will pick from the student's marks (mirrors PracticeLevelService::autoLevel):
 * the highest level open to them that has enough questions; easy otherwise. Shown only on the instructions screen.
 */
function autoLevel(modes: TestModes | null): PracticeLevel {
  const levels = modes?.practice.levels;
  return [...LEVELS].reverse().find((l) => levels?.[l]?.available && levels[l].open !== false) ?? "easy";
}

/** Length for Practice / Topic tests (mirrors backend rules). */
function configFor(base: TestSummaryConfig, sel: TestSelection, modes: TestModes | null): TestSummaryConfig {
  if (sel.mode === "practice" && modes) {
    const lvl = modes.practice.levels?.[autoLevel(modes)];
    if (lvl) return { ...base, totalQuestions: lvl.questions, durationMinutes: lvl.minutes };
    return { ...base, totalQuestions: modes.practice.questions, durationMinutes: modes.practice.minutes };
  }
  return base;
}

function modeOptions(config: TestSummaryConfig | null): Opt[] {
  const len = config ? `${config.totalQuestions} questions · ${formatDuration(config.durationMinutes)} · ` : "";
  return [
    { id: "practice", name: "Practice test", meta: "The whole subject, at the level your marks have reached" },
    { id: "topic", name: "Topic test", meta: `${len}make one topic strong` },
  ];
}

async function loadOptions(step: StepKey, sel: TestSelection, config: TestSummaryConfig | null): Promise<Opt[]> {
  switch (step) {
    case "mode":
      return modeOptions(config);
    case "subject":
      return (await catalogService.subjects(sel.category, (sel.category === "class" ? sel.classId : sel.examId) ?? "")).map((s) => ({ ...s, meta: `${s.topicCount} topics`, icon: s.icon }));
    case "topic":
      return (await catalogService.topics(sel.subjectId ?? "")).map((t) => ({ ...t, meta: `${t.questionCount} ${t.questionCount === 1 ? "question" : "questions"} in bank` }));
  }
}

interface Props {
  course: WizardCourse;
  /** Deep link (e.g. "Practise Physics"): test type, subject or topic chosen ahead. */
  initial?: Pick<TestSelection, "mode" | "subjectId" | "topicId"> | null;
}

export function ConfigWizard({ course, initial }: Props) {
  const { href } = useSite();
  const router = useRouter();
  const toast = useToast();
  const base: TestSelection =
    course.category === "class" ? { category: "class", classId: course.id, boardId: course.boardId } : { category: "entrance", examId: course.id };
  // A deep link to a topic is a topic test.
  const [sel, setSel] = useState<TestSelection>(() => ({ ...base, mode: initial?.mode ?? (initial?.topicId ? "topic" : undefined) }));
  const steps = useMemo(() => stepsFor(sel.mode), [sel.mode]);
  const [modes, setModes] = useState<TestModes | null>(null);
  const [labels, setLabels] = useState<SelectionLabels>(() => ({ category: course.name, mode: modeOptions(null).find((o) => o.id === sel.mode)?.name }));
  // Test type chosen ahead (e.g. ?mode=practice): open on the subject step.
  const [stepIdx, setStepIdx] = useState(sel.mode ? 1 : 0);
  const [briefing, setBriefing] = useState(false);
  const [options, setOptions] = useState<Opt[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [touched, setTouched] = useState(false);
  const [config, setConfig] = useState<TestSummaryConfig | null>(null);
  const [starting, setStarting] = useState(false);
  const [inProgressId, setInProgressId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(!!initial?.subjectId);

  const step = steps[stepIdx];
  const value = valueOf(step, sel);
  // The choices made before this step: its options depend only on these.
  const parentKey = steps.slice(0, stepIdx).map((s) => valueOf(s, sel) ?? "").join("|");

  // Rules depend on the course (the super admin can set them per class or exam).
  useEffect(() => {
    testService
      .config(course.category === "class" ? { classId: course.id } : { examId: course.id })
      .then(setConfig)
      .catch(() => setConfig({ totalQuestions: 50, durationMinutes: 60, marksPerQuestion: 4, negativeMarks: 1 }));
  }, [course.category, course.id]);

  // Practice test: load subject test availability and length.
  useEffect(() => {
    if (sel.mode !== "practice" || !sel.subjectId) return setModes(null);
    let cancelled = false;
    testModeService
      .forSubject(sel.subjectId)
      .then((m) => !cancelled && setModes(m))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sel.mode, sel.subjectId]);

  /* Deep link: resolve the names of the values chosen ahead, then jump to the first open step. */
  useEffect(() => {
    if (!initial?.subjectId) return;
    let cancelled = false;
    (async () => {
      const start: TestSelection = { ...sel, subjectId: initial.subjectId, topicId: initial.topicId };
      const lbl: SelectionLabels = { category: course.name };
      const clean: TestSelection = { ...base, mode: start.mode };
      if (start.mode) lbl.mode = modeOptions(null).find((o) => o.id === start.mode)?.name;
      // Subject, then topic (kept even when the test type is still to be chosen).
      for (const s of (["subject", "topic"] as const).filter((x) => (stepsFor(start.mode) as string[]).includes(x))) {
        const v = valueOf(s, start);
        if (!v) break;
        try {
          const hit = (await loadOptions(s, start, null)).find((o) => o.id === v);
          if (!hit) break;
          lbl[s] = hit.name;
          clean[FIELD[s]] = hit.id;
        } catch {
          break;
        }
      }
      if (cancelled) return;
      const list = stepsFor(clean.mode);
      // Land on the first step still open (or the last one, with "Start test" one click away).
      const open = list.findIndex((s) => !valueOf(s, clean));
      setSel(clean);
      setLabels(lbl);
      setStepIdx(open === -1 ? list.length - 1 : open);
      setResolving(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resolving) return;
    let cancelled = false;
    setOptions(null);
    setLoadErr(null);
    loadOptions(step, sel, config)
      .then((o) => !cancelled && setOptions(o))
      .catch((e: unknown) => !cancelled && setLoadErr(e instanceof Error ? e.message : "Couldn’t load options."));
    return () => {
      cancelled = true;
    };
    // Reload only when the step or the choices *before* it change — never when picking on this step.
    // The test-type cards also show the rules.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, resolving, nonce, parentKey, step === "mode" ? config : null]);

  const choose = (o: Opt) => {
    const idx = steps.indexOf(step);
    const next: TestSelection = { ...sel };
    const nextLabels: SelectionLabels = { ...labels };
    if (step === "mode") {
      next.mode = o.id as TestSelection["mode"];
      nextLabels.mode = o.name;
    } else {
      next[FIELD[step]] = o.id;
      nextLabels[step] = o.name;
    }
    // Clear everything after the changed step (the subject stays when only the test type changes).
    const later = step === "mode" ? (["topic"] as StepKey[]) : steps.slice(idx + 1);
    later.forEach((s) => clearStep(s, next, nextLabels));
    setSel(next);
    setLabels(nextLabels);
    setTouched(false);
  };

  const lastStep = stepIdx === steps.length - 1;

  // "Start test" on the last step: go full screen (needs this click) and show the instructions.
  const openBriefing = () => {
    const lvl = sel.mode === "practice" ? modes?.practice.levels?.[autoLevel(modes)] : undefined;
    if (sel.mode === "practice" && modes && (!modes.practice.available || lvl?.available === false)) {
      toast.info("Practice test isn’t available yet", "This subject doesn’t have enough questions yet. Try a topic test for now.");
      return;
    }
    if (config?.screenLock !== false) void enterFullscreen();
    setBriefing(true);
  };
  const closeBriefing = () => {
    setBriefing(false);
    exitFullscreen();
  };

  const goNext = () => {
    if (!value) {
      setTouched(true);
      return;
    }
    if (lastStep) openBriefing();
    else setStepIdx(stepIdx + 1);
    setTouched(false);
  };

  const goBack = () => stepIdx > 0 && setStepIdx(stepIdx - 1);

  const jump = (key: string) => {
    const i = steps.indexOf(key as StepKey);
    if (i >= 0) setStepIdx(i);
  };

  // "Begin test" on the instructions screen: create the attempt (the clock starts now) and open the exam.
  const start = async () => {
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
      setBriefing(false);
      // Didn't start: leave full screen, except to resume the test already running.
      if (!(e instanceof ApiError && e.code === "attempt_in_progress")) exitFullscreen();
      if (e instanceof ApiError && e.code === "attempt_in_progress") setInProgressId(e.errors.attemptId?.[0] ?? null);
      else if (e instanceof ApiError && e.code === "level_locked") toast.info("This level is locked", e.message);
      else if (e instanceof ApiError && (e.code === "subscription_required" || e.code === "pyq_requires_upgrade")) {
        toast.error(e.code === "pyq_requires_upgrade" ? "Intermediate or Advance plan required" : "Buy a plan to unlock", e.message);
        const planId = e.errors.planId?.[0];
        track({ category: "test", action: "blocked", status: "warning", label: e.code === "pyq_requires_upgrade" ? "PYQ requires Intermediate/Advance" : "Custom test needs a package", data: { planId } });
        router.push(planId ? `/subscription?plan=${planId}` : "/subscription");
      } else toast.error("Couldn’t start the test", e instanceof Error ? e.message : undefined);
    }
  };

  const crumbs = [
    { key: "course", label: "Course", value: course.name },
    ...steps.map((s) => ({ key: s, label: STEP_TITLE[s].crumb, value: s === "mode" ? labels.mode : labels[s] })),
  ];
  const useSearch = (options?.length ?? 0) > 6;
  const progress = ((stepIdx + (value ? 1 : 0)) / steps.length) * 100;

  return (
    <div>
      <div className="rounded-2xl border border-navy-100 bg-white p-4 sm:p-5">
        <SelectionBreadcrumb crumbs={crumbs} activeKey={step} onJump={jump} />
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-navy-100">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-navy-900 to-accent-400" animate={{ width: `${progress}%` }} transition={{ type: "spring", stiffness: 120, damping: 22 }} />
        </div>
      </div>

      <div className="mt-6">
        <AnimatePresence mode="wait">
          {resolving ? (
            <motion.div key="resolving" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-[74px] rounded-2xl" />
              ))}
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
                    <SearchableSelect
                      label="Search"
                      options={options.map((o) => ({ value: o.id, label: o.name, description: o.meta }))}
                      value={value}
                      onChange={(v) => {
                        const o = options.find((x) => x.id === v);
                        if (o) choose(o);
                      }}
                      placeholder={`Search ${step}s…`}
                    />
                  </div>
                )}
              </div>
              {loadErr ? (
                <ErrorState message={loadErr} onRetry={() => setNonce((n) => n + 1)} />
              ) : !options ? (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2" aria-busy="true">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-[74px] rounded-2xl" />
                  ))}
                </div>
              ) : options.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-navy-200 p-8 text-center text-sm text-navy-500">Nothing available here yet. Go back and pick something else.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                  {options.map((o, i) => {
                    const Icon = o.icon ? SUBJECT_ICON[o.icon] : step === "mode" ? MODE_ICON[o.id as keyof typeof MODE_ICON] : Layers;
                    return <OptionCard key={o.id} index={i} selected={value === o.id} onClick={() => choose(o)} title={o.name} description={o.meta} icon={<Icon className="h-5 w-5" />} />;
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

      <div className="sticky bottom-0 -mx-4 mt-8 flex items-center justify-between gap-3 border-t border-navy-100 bg-surface/90 px-4 py-4 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
        <Button variant="outline" onClick={goBack} leftIcon={<ArrowLeft className="h-4 w-4" />} disabled={starting || stepIdx === 0}>
          Back
        </Button>
        {lastStep ? (
          <Button size="lg" onClick={goNext} disabled={resolving || !config} leftIcon={<PlayCircle />}>
            Start test
          </Button>
        ) : (
          <Button onClick={goNext} rightIcon={<ArrowRight className="h-4 w-4" />} disabled={resolving}>
            Next
          </Button>
        )}
      </div>

      {/* Full-screen instructions; the test is created only on "Begin test". */}
      <AnimatePresence>
        {briefing && (
          <TestBriefing
            labels={sel.mode === "practice" && modes ? { ...labels, level: LEVEL_NAME[autoLevel(modes)] } : labels}
            config={config ? configFor(config, sel, modes) : null}
            screenLock={config?.screenLock !== false}
            maxWarnings={config?.maxWarnings ?? 3}
            starting={starting}
            onBegin={() => void start()}
            onCancel={closeBriefing}
          />
        )}
      </AnimatePresence>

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
