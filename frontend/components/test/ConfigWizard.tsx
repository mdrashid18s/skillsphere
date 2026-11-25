"use client";

import { track } from "@/utils/tracker";
import { useSite } from "@/contexts/SiteContext";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Atom, BookOpen, Dna, FlaskConical, GraduationCap, Layers, Microscope, PlayCircle, Sigma, Trophy } from "lucide-react";
import type { CatalogItem, SelectionLabels, TestCategory, TestSelection } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";
import { catalogService } from "@/services/catalog.service";
import { testService } from "@/services/test.service";
import { ApiError } from "@/types/api";
import { useToast } from "@/contexts/ToastContext";
import { accessToast } from "@/utils/testAccess";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { SearchableSelect } from "@/components/common/SearchableSelect";
import { ErrorState, Skeleton } from "@/components/common/Feedback";
import { OptionCard } from "./OptionCard";
import { SelectionBreadcrumb } from "./SelectionBreadcrumb";
import { TestSummary } from "./TestSummary";

type StepKey = "class" | "board" | "exam" | "subject" | "topic" | "subtopic";
type Field = "classId" | "boardId" | "examId" | "subjectId" | "topicId" | "subtopicId";

const FIELD: Record<StepKey, Field> = { class: "classId", board: "boardId", exam: "examId", subject: "subjectId", topic: "topicId", subtopic: "subtopicId" };
const LABEL_KEY: Record<StepKey, keyof SelectionLabels> = { class: "class", board: "board", exam: "exam", subject: "subject", topic: "topic", subtopic: "subtopic" };
const STEP_TITLE: Record<StepKey, { title: string; hint: string }> = {
  class: { title: "Select your class", hint: "Questions follow your class syllabus." },
  board: { title: "Select your board", hint: "We align topics to your curriculum." },
  exam: { title: "Select an entrance exam", hint: "Questions follow the exam pattern." },
  subject: { title: "Select a subject", hint: "Choose what you want to practise." },
  topic: { title: "Select a topic", hint: "Narrow it down to a chapter." },
  subtopic: { title: "Select a subtopic", hint: "The test focuses here first." },
};

const SUBJECT_ICON = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen } as const;

interface Opt extends CatalogItem {
  meta?: string;
  icon?: keyof typeof SUBJECT_ICON;
}

function stepsFor(c: TestCategory): StepKey[] {
  return c === "class" ? ["class", "board", "subject", "topic", "subtopic"] : ["exam", "subject", "topic", "subtopic"];
}

async function loadOptions(step: StepKey, sel: TestSelection): Promise<Opt[]> {
  switch (step) {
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
  const steps = useMemo(() => stepsFor(category), [category]);
  const [sel, setSel] = useState<TestSelection>(() => ({ ...(initial ?? {}), category }));
  const [labels, setLabels] = useState<SelectionLabels>({ category: category === "class" ? "Class-wise" : "Entrance Exam" });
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
  const value = sel[FIELD[step]];

  useEffect(() => {
    testService.config().then(setConfig).catch(() => setConfig({ totalQuestions: 50, durationMinutes: 60, marksPerQuestion: 4, negativeMarks: 1 }));
  }, []);

  /* Deep link (e.g. a recommended test): resolve labels for prefilled values, then jump ahead. */
  useEffect(() => {
    if (!initial) return;
    let cancelled = false;
    (async () => {
      const lbl: SelectionLabels = { category: category === "class" ? "Class-wise" : "Entrance Exam" };
      let reached = 0;
      for (const [i, s] of steps.entries()) {
        const v = initial[FIELD[s]];
        if (!v) break;
        try {
          const opts = await loadOptions(s, initial);
          const hit = opts.find((o) => o.id === v);
          if (!hit) break;
          lbl[LABEL_KEY[s]] = hit.name;
          reached = i + 1;
        } catch {
          break;
        }
      }
      if (cancelled) return;
      const clean: TestSelection = { category };
      steps.slice(0, reached).forEach((s) => (clean[FIELD[s]] = initial[FIELD[s]]));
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
    loadOptions(step, sel)
      .then((o) => !cancelled && setOptions(o))
      .catch((e: unknown) => !cancelled && setLoadErr(e instanceof Error ? e.message : "Couldn’t load options."));
    return () => {
      cancelled = true;
    };
    // Reload only when the step or its parent choices change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, showSummary, resolving, nonce, sel.classId, sel.examId, sel.subjectId, sel.topicId]);

  const choose = (o: Opt) => {
    const idx = steps.indexOf(step);
    const next: TestSelection = { ...sel, [FIELD[step]]: o.id };
    const nextLabels: SelectionLabels = { ...labels, [LABEL_KEY[step]]: o.name };
    // Clear everything after the changed step.
    steps.slice(idx + 1).forEach((s) => {
      delete next[FIELD[s]];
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
              {config && <TestSummary labels={labels} config={config} />}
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
                    const Icon = o.icon ? SUBJECT_ICON[o.icon] : step === "class" ? GraduationCap : step === "exam" ? Trophy : Layers;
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
        <Button variant="outline" onClick={goBack} leftIcon={<ArrowLeft className="h-4 w-4" />} disabled={starting}>
          Back
        </Button>
        {showSummary ? (
          <Button size="lg" onClick={start} loading={starting} leftIcon={<PlayCircle className="h-5 w-5" />}>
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
            <Button onClick={() => router.push(href(`/test/${inProgressId}`))}>Resume test</Button>
          </>
        }
      />
    </div>
  );
}
