"use client";

import { track } from "@/utils/tracker";
import { useSite } from "@/contexts/SiteContext";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Atom, BookOpen, Check, ChevronRight, Dna, FlaskConical, Layers, Microscope, Shuffle, Sigma, Target } from "lucide-react";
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
import { SearchableSelect } from "@/components/common/SearchableSelect";
import { ErrorState, Skeleton } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";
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
const STEP_TITLE: Record<StepKey, { title: string; crumb: string }> = {
  mode: { title: "Select test type", crumb: "Test type" },
  subject: { title: "Select a subject", crumb: "Subject" },
  topic: { title: "Select a topic", crumb: "Topic" },
};

const SUBJECT_ICON = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen } as const;
const MODE_ICON = { topic: Target, practice: Shuffle } as const;
const MODE_TONE = { practice: "tone-success", topic: "tone-info" } as const;
/** Icon tile colours for subjects and topics, in turn. */
const TONES = ["tone-info", "tone-success", "tone-violet", "tone-warning"] as const;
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
  const len = config ? ` · ${config.totalQuestions} Q · ${formatDuration(config.durationMinutes)}` : "";
  return [
    { id: "practice", name: "Practice test", meta: "Whole subject, at your level" },
    { id: "topic", name: "Topic test", meta: `One topic${len}` },
  ];
}

async function loadOptions(step: StepKey, sel: TestSelection, config: TestSummaryConfig | null): Promise<Opt[]> {
  switch (step) {
    case "mode":
      return modeOptions(config);
    case "subject":
      return (await catalogService.subjects(sel.category, (sel.category === "class" ? sel.classId : sel.examId) ?? "")).map((s) => ({ ...s, meta: `${s.topicCount} topics`, icon: s.icon }));
    case "topic":
      return (await catalogService.topics(sel.subjectId ?? "")).map((t) => ({ ...t, meta: `${t.questionCount} ${t.questionCount === 1 ? "question" : "questions"}` }));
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
  // The subject `modes` belongs to (it is stale for a moment after the subject changes).
  const [modesSubject, setModesSubject] = useState<string | null>(null);
  const [config, setConfig] = useState<TestSummaryConfig | null>(null);
  const [starting, setStarting] = useState(false);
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
    const subjectId = sel.subjectId;
    testModeService
      .forSubject(subjectId)
      .then((m) => {
        if (cancelled) return;
        setModes(m);
        setModesSubject(subjectId);
      })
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
    // Picking an option moves on by itself; on the last step it opens the instructions.
    const nextSteps = stepsFor(next.mode);
    if (idx < nextSteps.length - 1) setStepIdx(idx + 1);
    else openBriefing();
  };

  // The last pick: go full screen (needs this click) and show the instructions.
  const openBriefing = () => {
    if (config?.screenLock !== false) void enterFullscreen();
    setBriefing(true);
  };
  const closeBriefing = () => {
    setBriefing(false);
    exitFullscreen();
  };

  // A practice test whose subject has too few questions: close the instructions once that is known.
  useEffect(() => {
    if (!briefing || sel.mode !== "practice" || !modes || modesSubject !== sel.subjectId) return;
    const lvl = modes.practice.levels?.[autoLevel(modes)];
    if (!modes.practice.available || lvl?.available === false) {
      closeBriefing();
      toast.info("Practice test isn’t available yet", "This subject doesn’t have enough questions yet. Try a topic test for now.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [briefing, modes, modesSubject, sel.mode, sel.subjectId]);

  // A chip goes back to its step; only steps up to the first open one can be reached.
  const firstOpen = steps.findIndex((s) => !valueOf(s, sel));
  const reachable = firstOpen === -1 ? steps.length - 1 : firstOpen;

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
      // Didn't start: leave full screen.
      exitFullscreen();
      if (e instanceof ApiError && e.code === "level_locked") toast.info("This level is locked", e.message);
      else if (e instanceof ApiError && (e.code === "subscription_required" || e.code === "pyq_requires_upgrade")) {
        toast.error(e.code === "pyq_requires_upgrade" ? "Intermediate or Advance plan required" : "Buy a plan to unlock", e.message);
        const planId = e.errors.planId?.[0];
        track({ category: "test", action: "blocked", status: "warning", label: e.code === "pyq_requires_upgrade" ? "PYQ requires Intermediate/Advance" : "Custom test needs a package", data: { planId } });
        router.push(planId ? `/subscription?plan=${planId}` : "/subscription");
      } else toast.error("Couldn’t start the test", e instanceof Error ? e.message : undefined);
    }
  };

  // Chips on top: the course (from the profile), then each step: done ✓ with its pick, the open one dashed.
  const chips = [
    { key: "course", label: course.name, done: true, index: -1 },
    ...steps.map((s, i) => {
      const picked = s === "mode" ? labels.mode : labels[s];
      const done = !!valueOf(s, sel) && !!picked;
      return { key: s, label: done ? picked! : STEP_TITLE[s].crumb, done, index: i };
    }),
  ];
  const useSearch = (options?.length ?? 0) > 6;
  const skeletonRows = (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-[62px] rounded-xl" />
      ))}
    </div>
  );

  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-3 shadow-card no-hover sm:p-4">
      <div className="flex flex-wrap items-center gap-1 min-[360px]:gap-1.5">
        {chips.map((c) => {
          const active = c.key === step;
          const canJump = c.index >= 0 && c.index <= reachable && !active;
          return (
            <button
              key={c.key}
              type="button"
              disabled={!canJump}
              onClick={() => setStepIdx(c.index)}
              title={c.label}
              className={cn(
                "inline-flex max-w-[150px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold transition min-[360px]:px-2.5 min-[360px]:py-1 min-[360px]:text-[12px] sm:max-w-[180px] sm:text-[12.5px]",
                active
                  ? "border-dashed border-royal-400 bg-royal-50 text-royal-700"
                  : c.done
                    ? "border-royal-200 bg-royal-50/60 text-royal-700"
                    : "border-transparent bg-navy-50 text-navy-500",
                canJump ? "cursor-pointer hover:border-royal-400" : "cursor-default",
              )}
            >
              {c.done && !active && <Check className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{c.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {resolving ? (
          <motion.div key="resolving" className="mt-3">
            {skeletonRows}
          </motion.div>
        ) : (
          <motion.div key={step} className="mt-3" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold text-navy-900 sm:text-[17px]">{STEP_TITLE[step].title}</h2>
              {useSearch && options && (
                <div className="w-full sm:w-64">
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
              skeletonRows
            ) : options.length === 0 ? (
              <p className="rounded-xl border border-dashed border-navy-200 p-6 text-center text-sm text-navy-500">Nothing here yet</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {options.map((o, i) => {
                  const Icon = o.icon ? SUBJECT_ICON[o.icon] : step === "mode" ? MODE_ICON[o.id as keyof typeof MODE_ICON] : Layers;
                  const tone = step === "mode" ? MODE_TONE[o.id as keyof typeof MODE_TONE] : TONES[i % TONES.length];
                  const selected = value === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => choose(o)}
                      disabled={starting}
                      aria-pressed={selected}
                      className={cn(
                        "flex w-full min-w-0 items-center gap-3 rounded-xl border p-2.5 text-left transition sm:p-3",
                        selected ? "border-royal-400 bg-royal-50/60" : "border-navy-100 bg-white hover:border-navy-300 hover:bg-navy-50/40",
                      )}
                    >
                      <span className={cn("icon-chip grid h-10 w-10 shrink-0 place-items-center rounded-xl", tone)}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[14px] font-semibold leading-snug text-navy-900">{o.name}</span>
                        {o.meta && <span className="block truncate text-[12.5px] text-navy-500">{o.meta}</span>}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-navy-400" />
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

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
    </div>
  );
}
