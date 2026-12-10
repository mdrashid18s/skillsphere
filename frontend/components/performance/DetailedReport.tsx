"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Clock, Info, Lightbulb, Minus, RotateCcw, X } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type ProgressTest, type QuestionCohort, type TestCompare } from "@/services/insights.service";
import { resultService } from "@/services/result.service";
import type { ReviewedQuestion, TestResult } from "@/types/result";
import type { Difficulty } from "@/types/test";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { OptionImage, QuestionImage } from "@/components/common/RichText";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatDate, formatDuration } from "@/utils/format";
import { cn } from "@/utils/cn";
import { shortOptions } from "@/utils/optionLayout";
import { answerStatus, formatKeys, hasKey } from "@/utils/answerKeys";

/*
 * Detailed report for one test (Performance → Detailed report):
 *   header (title, date, time, questions, difficulty) → score summary (marks, cohort, time)
 *   → topic breakdown (weakest first, target from the cohort) → question detail
 *   (answer sheet with filters, then every question with the cohort's right / wrong / blank and the answer;
 *   a row opens to show the question, the options and the explanation).
 * "Cohort" = the other students who answered the same questions.
 */

type Status = "correct" | "wrong" | "blank";
export type ReportFilter = "all" | Status;
type Filter = ReportFilter;

export const MODE_LABEL: Record<ProgressTest["mode"] | "pyq" | "curated", string> = { topic: "Topic test", practice: "Practice test", mock: "Mock test", pattern: "Exam-pattern", paper: "Practice paper", pyq: "PYQ paper", curated: "Curated test" };
const DIFF_LABEL: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const DIFF_CLASS: Record<Difficulty, string> = { easy: "text-navy-500", medium: "font-semibold text-navy-700", hard: "font-semibold text-danger-600" };

/** Same bands as the rest of the Performance page: 80+ proficient, 60–79 progressing, below 60 needs attention. */
function band(pct: number) {
  // `ring`: the same colour as the label, so the score ring and its band always match.
  if (pct >= 80) return { label: "Proficient", text: "text-success-700", ring: "#059669" };
  if (pct >= 60) return { label: "Progressing", text: "text-warning-700", ring: "#D97706" };
  return { label: "Needs attention", text: "text-danger-600", ring: "#DC2626" };
}

/** Partly right (multiple correct) counts with the wrong ones, as in the result. */
const statusOf = (q: ReviewedQuestion): Status => {
  const s = answerStatus(q);
  return s === "skipped" ? "blank" : s === "correct" ? "correct" : "wrong";
};
const shortDate = (iso: string | null) => (iso ? formatDate(iso, { day: "numeric", month: "short" }) : "");

/* ================================================================== picker + report */

export function DetailedReport({
  tests,
  initialAttemptId,
  initialFilter,
}: {
  tests: ProgressTest[];
  initialAttemptId?: string;
  initialFilter?: ReportFilter;
}) {
  const initialTest = useMemo(
    () => (initialAttemptId ? tests.find((t) => t.id === initialAttemptId) : undefined),
    [tests, initialAttemptId],
  );
  const modes = useMemo(() => Array.from(new Set(tests.map((t) => t.mode))), [tests]);
  // No "All tests": the type of the requested (or last taken) test is picked, and the student can switch type.
  const lastMode = initialTest?.mode ?? tests[tests.length - 1]?.mode ?? "topic";
  const [mode, setMode] = useState<ProgressTest["mode"]>(lastMode);
  const [id, setId] = useState(() => initialTest?.id ?? tests[tests.length - 1]?.id ?? "");
  useEffect(() => {
    if (initialTest) {
      setMode(initialTest.mode);
      setId(initialTest.id);
    }
  }, [initialTest]);
  useEffect(() => {
    if (!modes.includes(mode)) setMode(lastMode);
  }, [modes, mode, lastMode]);
  // Newest first in the picker.
  const list = useMemo(() => tests.filter((t) => t.mode === mode).reverse(), [tests, mode]);
  useEffect(() => {
    if (list.length && !list.some((t) => t.id === id)) setId(list[0].id);
  }, [list, id]);

  const select = "h-9 w-full rounded-lg border border-navy-200 bg-white pl-3 pr-9 text-[13.5px] font-medium text-navy-900 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition hover:border-navy-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/50";
  const label = "shrink-0 text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-500";

  // Toolbar at the top of the report card: test type (fixed width) and the test (takes the rest, so titles fit).
  const picker = (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-5">
      <label className="flex items-center gap-3 md:w-[260px]">
        <span className={cn(label, "w-16 md:w-auto")}>Type</span>
        <select className={select} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
          {modes.map((m) => (
            <option key={m} value={m}>
              {MODE_LABEL[m]} ({tests.filter((t) => t.mode === m).length})
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-1 items-center gap-3">
        <span className={cn(label, "w-16 md:w-auto")}>Test</span>
        <select className={select} value={id} onChange={(e) => setId(e.target.value)}>
          {list.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
              {t.date ? ` · ${shortDate(t.date)}` : ""}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return id ? <ReportBody key={id} attemptId={id} picker={picker} initialFilter={initialFilter} /> : null;
}

function ReportBody({ attemptId, picker, initialFilter }: { attemptId: string; picker: React.ReactNode; initialFilter?: ReportFilter }) {
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([resultService.get(attemptId), insightsService.compare(attemptId), resultService.review(attemptId)]),
    [attemptId],
  );

  const ready = !loading && !error && data;
  const questions = ready ? [...data[2]].sort((a, b) => a.number - b.number) : [];

  return (
    <div className="space-y-5">
      {/* One card: picker toolbar, the test's title and actions, then the four summary figures. */}
      <section className="no-hover overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
        <div className="border-b border-navy-100 bg-surface/70 px-5 py-3 sm:px-6">{picker}</div>
        {loading ? (
          <div className="space-y-3 p-5 sm:p-6">
            <CardSkeleton lines={1} className="border-0 p-0 shadow-none" />
            <CardSkeleton lines={2} className="border-0 p-0 shadow-none" />
          </div>
        ) : !ready ? (
          <div className="p-5 sm:p-6">
            <ErrorState message={error?.message ?? "Couldn’t load this report."} onRetry={reload} />
          </div>
        ) : (
          <>
            <ReportHeader result={data[0]} questions={questions} attemptId={attemptId} />
            <Summary result={data[0]} compare={data[1]} total={questions.length} />
          </>
        )}
      </section>

      {ready ? (
        <>
          <TopicBreakdown compare={data[1]} questions={questions} />
          <QuestionDetail compare={data[1]} questions={questions} initialFilter={initialFilter} />
        </>
      ) : (
        loading && <CardSkeleton lines={6} />
      )}
    </div>
  );
}

/* ================================================================== header */

function ReportHeader({ result, questions, attemptId }: { result: TestResult; questions: ReviewedQuestion[]; attemptId: string }) {
  const { href } = useSite();
  // The paper's overall difficulty: the most common level among its questions.
  const counts = questions.reduce<Record<Difficulty, number>>((m, q) => ({ ...m, [q.difficulty]: m[q.difficulty] + 1 }), { easy: 0, medium: 0, hard: 0 });
  const level = (Object.keys(counts) as Difficulty[]).sort((a, b) => counts[b] - counts[a])[0];
  const meta = [
    formatDate(result.submittedAt, { weekday: "short", day: "numeric", month: "long", year: "numeric" }),
    `${Math.round(result.durationSeconds / 60)} minutes`,
    `${questions.length} questions`,
    "Online",
    `${DIFF_LABEL[level]} difficulty`,
  ];
  return (
    <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="min-w-0">
        <h2 className="font-display text-[19px] font-bold leading-snug tracking-[-0.015em] text-navy-900 sm:text-[21px]">{result.title}</h2>
        <p className="mt-1.5 flex flex-wrap items-center gap-y-1 text-[13px] text-navy-500">
          {meta.map((m, i) => (
            <Fragment key={m}>
              {i > 0 && <span className="mx-2.5 h-3.5 w-px bg-navy-200" aria-hidden />}
              <span>{m}</span>
            </Fragment>
          ))}
        </p>
      </div>
      <ButtonLink href={href(`/results/${attemptId}/report`)} variant="outline" size="sm" leftIcon={<RotateCcw />} className="shrink-0">
        Sweep &amp; retake
      </ButtonLink>
    </div>
  );
}

/* ================================================================== summary */

/** Dividers for a 4-cell strip: 1 column on phones, 2 on small screens, 4 on large. */
const CELL_BORDER = ["", "border-t sm:border-t-0 sm:border-l", "border-t lg:border-t-0 lg:border-l", "border-t sm:border-l lg:border-t-0"];

function Cell({ i, label, children, sub }: { i: number; label: string; children: React.ReactNode; sub: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col border-navy-100 px-5 py-4 sm:px-6", CELL_BORDER[i])}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-500">{label}</p>
      <div className="mt-2 flex min-h-[44px] items-center">{children}</div>
      <p className="mt-1 text-[12px] text-navy-500">{sub}</p>
    </div>
  );
}

function Summary({ result, compare, total }: { result: TestResult; compare: TestCompare; total: number }) {
  const pct = total ? Math.round((result.correct / total) * 100) : 0;
  const b = band(pct);
  const others = compare.peers.count > 1;
  const big = "font-display text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums text-navy-900";
  return (
    <div className="grid border-t border-navy-100 sm:grid-cols-2 lg:grid-cols-4">
      <Cell i={0} label="Score" sub={<span className={cn("font-semibold", b.text)}>{b.label}</span>}>
        <div className="flex items-center gap-3">
          {/* Ring and % in the band's colour, the same as the label under it. */}
          <ScoreRing value={pct} max={100} size={44} stroke={5} color={b.ring} textColor={b.ring} scoreColored={false} format={(v) => `${Math.round(v)}%`} />
          <p className={big}>
            {result.correct}
            <span className="text-[14px] font-medium text-navy-400"> / {total}</span>
          </p>
        </div>
      </Cell>
      <Cell i={1} label="Marks" sub={`Score ${result.score} of ${result.maxScore}`}>
        <p className="flex items-center gap-4 font-display text-[20px] font-bold tabular-nums">
          <span className="inline-flex items-center gap-1 text-success-600" title="Correct">
            <Check className="h-4 w-4" strokeWidth={3} />
            {result.correct}
          </span>
          <span className="inline-flex items-center gap-1 text-danger-600" title="Incorrect">
            <X className="h-4 w-4" strokeWidth={3} />
            {result.incorrect}
          </span>
          <span className="inline-flex items-center gap-1 text-navy-400" title="Not answered">
            <Minus className="h-4 w-4" strokeWidth={3} />
            {result.unattempted}
          </span>
        </p>
      </Cell>
      <Cell i={2} label="Course average" sub={others ? `avg · high ${Math.round(compare.peers.highest)}% · low ${Math.round(compare.peers.lowest)}%` : "No other student has taken this test yet"}>
        <p className={big}>{others ? `${Math.round(compare.peers.average)}%` : "—"}</p>
      </Cell>
      <Cell i={3} label="Time" sub={`of ${Math.round(result.durationSeconds / 60)} min`}>
        <p className={big}>{formatDuration(result.timeTakenSeconds)}</p>
      </Cell>
    </div>
  );
}

/* ================================================================== topic breakdown */

const DOT: Record<Status, string> = { correct: "bg-success-500", wrong: "bg-danger-500", blank: "bg-navy-200" };

function TopicBreakdown({ compare, questions }: { compare: TestCompare; questions: ReviewedQuestion[] }) {
  // A dropdown that starts open; the student can close it.
  const [open, setOpen] = useState(true);
  const topics = compare.topics ?? [];
  if (!topics.length) return null;
  return (
    <section id="question-detail" className="no-hover scroll-mt-20 rounded-2xl border border-navy-100 bg-white shadow-card">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left">
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-500">
          Topic breakdown <span className="ml-1.5 font-normal normal-case tracking-normal text-navy-400">weakest first · target from the course average</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-navy-600">
          {topics.length} {topics.length === 1 ? "topic" : "topics"} {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>
      {open && (
        <div className="px-2 pb-3 sm:px-3">
          <div className="hidden grid-cols-[minmax(140px,1.1fr)_minmax(160px,1.2fr)_minmax(120px,1.3fr)_72px_104px] gap-4 border-b border-navy-100 px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-400 md:grid">
            <span>Topic</span>
            <span>Marks</span>
            <span />
            <span className="text-right">Score</span>
            <span>Target</span>
          </div>
          {topics.map((t) => {
            const marks = questions.filter((q) => q.topic === t.name).map(statusOf);
            const onTarget = t.target === null ? null : t.correct >= t.target;
            return (
              <div
                key={t.id}
                className={cn("grid grid-cols-2 items-center gap-x-4 gap-y-2 rounded-xl px-3 py-3.5 md:grid-cols-[minmax(140px,1.1fr)_minmax(160px,1.2fr)_minmax(120px,1.3fr)_72px_104px]", onTarget === false && "bg-warning-50/60")}
              >
                <div className="col-span-2 min-w-0 md:col-span-1">
                  <p className="truncate text-[14px] font-semibold text-navy-900">{t.name}</p>
                  <p className="text-[12px] text-navy-500">{t.cohort === null ? "no course average yet" : `course average ${Math.round(t.cohort)}%`}</p>
                </div>
                <div className="col-span-2 md:col-span-1">
                  <div className="flex flex-wrap gap-1" aria-hidden>
                    {marks.map((m, i) => (
                      <span key={i} className={cn("h-2.5 w-2.5 rounded-[3px]", DOT[m])} />
                    ))}
                  </div>
                  <p className="mt-1 text-[12px] text-navy-500">
                    {t.correct} of {t.total}
                  </p>
                </div>
                <div className="relative col-span-2 h-1.5 rounded-full bg-navy-100 md:col-span-1">
                  {/* Bar in the band's colour, the same as the score next to it. */}
                  <div className="h-full rounded-full" style={{ width: `${t.score}%`, background: band(t.score).ring }} />
                  {/* Cohort tick; until other students answer, a light grey tick holds its place at 50%. */}
                  {t.cohort !== null ? (
                    <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-navy-600" style={{ left: `calc(${t.cohort}% - 1px)` }} title={`Course average ${Math.round(t.cohort)}%`} />
                  ) : (
                    <span className="absolute -top-1 left-[calc(50%-1px)] h-3.5 w-0.5 rounded-full bg-navy-300" title="Course average appears when other students take this test" />
                  )}
                </div>
                <p className={cn("font-display text-[17px] font-bold tabular-nums md:text-right", band(t.score).text)}>{Math.round(t.score)}%</p>
                <div>
                  {onTarget === null ? (
                    <span className="text-[12px] text-navy-400">—</span>
                  ) : (
                    <>
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1 ring-inset", onTarget ? "bg-success-50 text-success-700 ring-success-500/20" : "bg-warning-50 text-warning-700 ring-warning-500/25")}>
                        {onTarget ? "On target" : "Under"}
                      </span>
                      <p className="mt-0.5 text-[12px] text-navy-500">target {t.target}</p>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ================================================================== question detail */

const CHIP: Record<Status, string> = {
  correct: "bg-success-600 text-white hover:bg-success-700",
  wrong: "bg-danger-600 text-white hover:bg-danger-700",
  blank: "bg-warning-100 text-warning-800 ring-1 ring-inset ring-warning-300 hover:bg-warning-200",
};
const NUM_BOX: Record<Status, string> = {
  correct: "border-success-200 text-success-700",
  wrong: "border-danger-200 text-danger-600",
  blank: "border-warning-300 text-warning-700",
};

function QuestionDetail({
  compare,
  questions,
  initialFilter,
}: {
  compare: TestCompare;
  questions: ReviewedQuestion[];
  initialFilter?: ReportFilter;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter ?? "all");
  useEffect(() => {
    if (initialFilter) setFilter(initialFilter);
  }, [initialFilter]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const stats = useMemo(() => new Map((compare.questionStats ?? []).map((s) => [s.id, s.cohort])), [compare]);
  const counts = useMemo(() => {
    const c = { correct: 0, wrong: 0, blank: 0 };
    questions.forEach((q) => c[statusOf(q)]++);
    return c;
  }, [questions]);
  const total = questions.length;

  // Grouped by topic, in the order topics first appear in the paper.
  const groups = useMemo(() => {
    const map = new Map<string, ReviewedQuestion[]>();
    questions.forEach((q) => map.set(q.topic, [...(map.get(q.topic) ?? []), q]));
    return Array.from(map, ([topic, qs]) => ({ topic, qs }));
  }, [questions]);

  // The whole section is a dropdown (open at first), and so is each topic inside it: the first topic starts open (or all matching topics when filtered).
  const [sectionOpen, setSectionOpen] = useState(true);
  const defaultOpen = (activeFilter: Filter) =>
    activeFilter === "all"
      ? new Set(groups[0] ? [groups[0].topic] : [])
      : new Set(groups.filter((g) => g.qs.some((q) => statusOf(q) === activeFilter)).map((g) => g.topic));
  const [openTopics, setOpenTopics] = useState<Set<string>>(() => defaultOpen(filter));
  useEffect(() => {
    setOpenTopics(defaultOpen(filter));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, filter]);
  useEffect(() => {
    if (initialFilter && initialFilter !== "all" && questions.length) {
      setTimeout(() => document.getElementById("question-detail")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    }
  }, [initialFilter, questions.length]);
  const allOpen = groups.length > 0 && groups.every((g) => openTopics.has(g.topic));
  const toggleTopic = (topic: string) =>
    setOpenTopics((s) => {
      const n = new Set(s);
      if (n.has(topic)) n.delete(topic);
      else n.add(topic);
      return n;
    });

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const jumpTo = (q: ReviewedQuestion) => {
    setFilter("all");
    setOpenTopics((s) => new Set(s).add(q.topic));
    setOpen((s) => new Set(s).add(q.id));
    // Wait a moment for the topic to open, then scroll to the question.
    setTimeout(() => document.getElementById(`dq-${q.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  const filters: { k: Filter; label: string; n: number; dot?: string }[] = [
    { k: "all", label: "All", n: total },
    { k: "correct", label: "Correct", n: counts.correct, dot: "bg-success-500" },
    { k: "wrong", label: "Incorrect", n: counts.wrong, dot: "bg-danger-500" },
    { k: "blank", label: "Unanswered", n: counts.blank, dot: "bg-warning-300" },
  ];

  return (
    <section id="question-detail" className="no-hover scroll-mt-20 rounded-2xl border border-navy-100 bg-white shadow-card">
      {/* Dropdown header, like Topic breakdown */}
      <div className="flex items-center gap-2 px-5 py-4">
        <button type="button" onClick={() => setSectionOpen((o) => !o)} aria-expanded={sectionOpen} className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-500">
            Question detail <span className="ml-1.5 font-normal normal-case tracking-normal text-navy-400">answer sheet, then each question with its answer</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-navy-600">
            {total} {total === 1 ? "question" : "questions"} {sectionOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>
        {sectionOpen && (
          <button
            type="button"
            onClick={() => setOpenTopics(allOpen ? new Set() : new Set(groups.map((g) => g.topic)))}
            className="shrink-0 rounded-lg px-2.5 py-1 text-[12.5px] font-medium text-royal-700 transition-colors hover:bg-royal-50"
          >
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        )}
      </div>

      {sectionOpen && (
      <div className="border-t border-navy-100">
        {/* Answer sheet */}
        <div className="border-b border-navy-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-[14px] font-semibold text-navy-900">
              Answer sheet{" "}
              <span className="ml-1.5 font-normal text-navy-500">
                {counts.correct} of {total} correct · {total ? Math.round((counts.correct / total) * 100) : 0}%
              </span>
            </p>
            <div role="tablist" aria-label="Show questions" className="flex flex-wrap gap-1.5">
              {filters.map((f) => (
                <button
                  key={f.k}
                  role="tab"
                  aria-selected={filter === f.k}
                  onClick={() => setFilter(f.k)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/50",
                    filter === f.k ? "bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-200" : "text-navy-600 hover:bg-navy-50",
                  )}
                >
                  {f.dot && <span className={cn("h-2 w-2 rounded-sm", f.dot)} aria-hidden />}
                  {f.label} <span className="tabular-nums text-navy-400">({f.n})</span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {questions.map((q) => {
              const s = statusOf(q);
              const dim = filter !== "all" && filter !== s;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => jumpTo(q)}
                  title={`Question ${q.number}: ${s === "correct" ? "correct" : s === "wrong" ? "incorrect" : "not answered"}`}
                  className={cn(
                    "grid h-9 min-w-9 place-items-center rounded-lg px-1.5 text-[13px] font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60 focus-visible:ring-offset-1",
                    CHIP[s],
                    dim && "opacity-25",
                    open.has(q.id) && "ring-2 ring-royal-500 ring-offset-2",
                  )}
                >
                  {q.number}
                </button>
              );
            })}
          </div>
        </div>

        {/* Column heads */}
        <div className={cn("hidden grid-cols-[44px_24px_minmax(0,1fr)_84px_220px_84px_20px] items-center gap-3 border-b border-navy-100 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-400", openTopics.size > 0 && "lg:grid")}>
          <span>Q</span>
          <Check className="h-3.5 w-3.5" aria-label="Result" />
          <span>Topic</span>
          <span>Difficulty</span>
          <span>Others right · wrong · blank</span>
          <span className="text-right">Answer</span>
          <span />
        </div>

        {groups.map((g) => {
          const shown = g.qs.filter((q) => filter === "all" || statusOf(q) === filter);
          if (!shown.length) return null;
          const right = g.qs.filter((q) => statusOf(q) === "correct").length;
          const wrong = g.qs.filter((q) => statusOf(q) === "wrong").length;
          const blank = g.qs.length - right - wrong;
          const isOpen = openTopics.has(g.topic);
          const pct = Math.round((right / g.qs.length) * 100);
          return (
            <div key={g.topic} className="border-b border-navy-100 last:border-b-0">
              <button
                type="button"
                onClick={() => toggleTopic(g.topic)}
                aria-expanded={isOpen}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-navy-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-royal-500/50 sm:px-5",
                  isOpen ? "border-b border-navy-100 bg-surface/70" : "bg-white",
                )}
              >
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-navy-400 transition-transform", !isOpen && "-rotate-90")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold uppercase tracking-[0.08em] text-navy-800">{g.topic}</span>
                  <span className="mt-0.5 block text-[12px] text-navy-500">
                    {right} of {g.qs.length} correct · {g.qs.length} {g.qs.length === 1 ? "question" : "questions"}
                  </span>
                </span>
                <span className="hidden items-center gap-3 text-[12px] font-semibold tabular-nums sm:flex">
                  <span className="inline-flex items-center gap-1 text-success-700" title="Correct">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> {right}
                  </span>
                  <span className="inline-flex items-center gap-1 text-danger-600" title="Incorrect">
                    <X className="h-3.5 w-3.5" strokeWidth={2.5} /> {wrong}
                  </span>
                  <span className="inline-flex items-center gap-1 text-warning-700" title="Unanswered">
                    <Minus className="h-3.5 w-3.5" strokeWidth={2.5} /> {blank}
                  </span>
                </span>
                <span className="flex w-16 shrink-0 items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-navy-100">
                    <span className={cn("block h-full rounded-full", pct >= 70 ? "bg-success-500" : pct >= 40 ? "bg-warning-500" : "bg-danger-500")} style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <span className="w-9 shrink-0 text-right text-[12.5px] font-semibold tabular-nums text-navy-700">{pct}%</span>
              </button>
              {isOpen && shown.map((q) => <QuestionRow key={q.id} q={q} cohort={stats.get(q.id) ?? null} open={open.has(q.id)} onToggle={() => toggle(q.id)} />)}
            </div>
          );
        })}
      </div>
      )}
    </section>
  );
}

function CohortBar({ c }: { c: QuestionCohort | null }) {
  if (!c) return <span className="text-[12px] text-navy-400">No one else yet</span>;
  return (
    <span className="flex items-center gap-2.5" title={`${c.count} other ${c.count === 1 ? "student" : "students"} answered this`}>
      <span className="flex h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-navy-100">
        <span className="h-full bg-success-500" style={{ width: `${c.right}%` }} />
        <span className="h-full bg-danger-500" style={{ width: `${c.wrong}%` }} />
      </span>
      <span className="whitespace-nowrap text-[12px] font-semibold tabular-nums">
        <span className="text-success-700">{Math.round(c.right)}%</span>
        <span className="text-navy-300"> · </span>
        <span className="text-danger-600">{Math.round(c.wrong)}%</span>
        <span className="text-navy-300"> · </span>
        <span className="font-medium text-navy-400">{Math.round(c.blank)}%</span>
      </span>
    </span>
  );
}

function AnswerBoxes({ q, s }: { q: ReviewedQuestion; s: Status }) {
  const box = "grid h-7 w-7 place-items-center rounded-md border text-[12.5px] font-semibold";
  return (
    <span className="flex items-center justify-end gap-1.5">
      {s === "wrong" && (
        <span className={cn(box, "border-danger-200 bg-danger-50 text-danger-600")} title="Your answer">
          {formatKeys(q.selected)}
        </span>
      )}
      {s === "blank" && (
        <span className={cn(box, "border-dashed border-navy-200 text-navy-400")} title="Not answered">
          –
        </span>
      )}
      <span className={cn(box, "border-success-200 bg-success-50 text-success-700")} title="Correct answer">
        {formatKeys(q.correctOption)}
      </span>
    </span>
  );
}

/** How each result looks in the open question card: accent colour, chip and headline. */
const STATUS_LOOK: Record<Status, { bar: string; chip: string; icon: React.ReactNode; title: string }> = {
  correct: { bar: "bg-success-500", chip: "bg-success-50 text-success-700 ring-success-500/25", icon: <Check className="h-3.5 w-3.5" strokeWidth={3} />, title: "Correct" },
  wrong: { bar: "bg-danger-500", chip: "bg-danger-50 text-danger-700 ring-danger-500/25", icon: <X className="h-3.5 w-3.5" strokeWidth={3} />, title: "Wrong answer" },
  blank: { bar: "bg-warning-500", chip: "bg-warning-50 text-warning-800 ring-warning-500/30", icon: <Minus className="h-3.5 w-3.5" strokeWidth={3} />, title: "Not answered" },
};

/**
 * An opened question: a card with a coloured edge for the result, the question, the options as tiles
 * (your answer and the right answer tagged), the explanation and the details (difficulty, marks, time).
 */
function QuestionCard({ q, s, cohort }: { q: ReviewedQuestion; s: Status; cohort: QuestionCohort | null }) {
  const look = STATUS_LOOK[s];
  return (
    <div className="px-3 pb-3 sm:px-4 lg:pl-[68px] lg:pr-6">
      <div className="relative overflow-hidden rounded-xl border border-navy-100 bg-white shadow-[0_6px_18px_-14px_rgba(28,37,65,0.28)]">
        <span className={cn("absolute inset-y-0 left-0 w-1", look.bar)} aria-hidden />

        {/* Result, inline answer summary and details */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-navy-100 bg-surface/60 py-2 pl-4 pr-3">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset", look.chip)}>
            {look.icon} {look.title}
          </span>
          <span className="text-[12px] font-semibold text-navy-800">Q{q.number}</span>
          <span className="inline-flex flex-wrap items-center gap-1 text-[11.5px] text-navy-500">
            <span>·</span>
            {q.selected ? (
              <span>
                Chose{" "}
                <b className={cn("font-semibold", s === "correct" ? "text-success-700" : "text-danger-600")}>{formatKeys(q.selected)}</b>
              </span>
            ) : (
              <span className="font-medium text-warning-800">Blank</span>
            )}
            {s !== "correct" && (
              <>
                <span>·</span>
                <span>
                  Ans <b className="font-semibold text-success-700">{formatKeys(q.correctOption)}</b>
                </span>
              </>
            )}
            {cohort && (
              <>
                <span>·</span>
                <span>{Math.round(cohort.right)}% right</span>
              </>
            )}
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-1 text-[11px] font-medium text-navy-600">
            <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-inset ring-navy-100">{q.topic}</span>
            <span className={cn("rounded bg-white px-1.5 py-0.5 ring-1 ring-inset ring-navy-100", DIFF_CLASS[q.difficulty])}>{DIFF_LABEL[q.difficulty]}</span>
            <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-inset ring-navy-100">
              {q.marks} {q.marks === 1 ? "mark" : "marks"}
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 ring-1 ring-inset ring-navy-100">
              <Clock className="h-3 w-3 text-navy-400" /> {formatDuration(q.timeSpent)}
            </span>
          </span>
        </div>

        <div className="space-y-2.5 py-3 pl-4 pr-3 sm:pr-4">
          {/* Question */}
          <div className="flex items-start gap-2.5">
            <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-accent-400 px-1 text-[11.5px] font-bold leading-none text-white">Q{q.number}</span>
            <div className="min-w-0 flex-1">
              <QuestionContent compact html={q.textHtml} text={q.text} className="text-[14px] font-semibold leading-6 text-navy-900" />
              <QuestionImage compact src={q.imageUrl} className="mt-2" />
            </div>
          </div>

          {/* Options as compact tiles */}
          <ul className={cn("grid gap-2 md:grid-cols-2", shortOptions(q.options) && "min-[360px]:grid-cols-2")}>
            {q.options.map((o) => {
              const isRight = hasKey(q.correctOption, o.key);
              const isMine = hasKey(q.selected, o.key);
              return (
                <li
                  key={o.key}
                  className={cn(
                    "relative flex min-w-0 items-start gap-2.5 rounded-lg border px-3 py-2 text-[13px] leading-5 transition",
                    isRight ? "border-success-500 bg-success-50/70 text-navy-900" : isMine ? "border-danger-400 bg-danger-50/70 text-navy-900" : "border-navy-100 bg-white text-navy-600",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11.5px] font-bold",
                      isRight ? "bg-success-600 text-white" : isMine ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-500 ring-1 ring-inset ring-navy-100",
                    )}
                  >
                    {isRight ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : isMine ? <X className="h-3.5 w-3.5" strokeWidth={3} /> : o.key}
                  </span>
                  <span className="mt-0.5 min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <QuestionContent as="span" compact html={o.html} text={o.text} className="min-w-0" />
                      {(isRight || isMine) && (
                        <span className="inline-flex shrink-0 items-center gap-1">
                          {isMine && (
                            <span className={cn("rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold leading-none", isRight ? "bg-success-600 text-white" : "bg-danger-600 text-white")}>
                              Your answer<span className="hidden sm:inline"> · {o.key}</span>
                            </span>
                          )}
                          {isRight && (
                            <span className="rounded-full bg-white px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-success-700 ring-1 ring-inset ring-success-500/40">
                              Correct<span className="hidden sm:inline"> · {o.key}</span>
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <OptionImage compact src={o.imageUrl} label={o.key} />
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Explanation */}
          {(q.explanation || q.explanationHtml) && (
            <div className="rounded-lg border border-royal-100 bg-gradient-to-br from-royal-50/80 to-white px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-navy-900">
                <span className="grid h-5 w-5 place-items-center rounded-md bg-royal-600 text-white">
                  <Lightbulb className="h-3 w-3" />
                </span>
                Why {formatKeys(q.correctOption)} {q.correctOption.length > 1 ? "are" : "is"} correct
              </p>
              <QuestionContent html={q.explanationHtml} text={q.explanation} className="mt-1 text-[12.5px] leading-snug text-navy-700" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function QuestionRow({ q, cohort, open, onToggle }: { q: ReviewedQuestion; cohort: QuestionCohort | null; open: boolean; onToggle: () => void }) {
  const s = statusOf(q);
  const hardForMost = cohort !== null && cohort.count >= 3 && cohort.right < 30;
  return (
    <div id={`dq-${q.id}`} className={cn("border-b border-navy-100 last:border-b-0", open && "bg-surface/40")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="grid w-full grid-cols-[40px_20px_minmax(0,1fr)_auto_18px] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-navy-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-royal-500/50 sm:px-5 lg:grid-cols-[44px_24px_minmax(0,1fr)_84px_220px_84px_20px]"
      >
        <span className={cn("grid h-8 w-8 place-items-center rounded-lg border bg-white text-[13px] font-semibold tabular-nums", NUM_BOX[s])}>{q.number}</span>
        <span aria-label={s}>
          {s === "correct" ? <Check className="h-4 w-4 text-success-600" strokeWidth={2.5} /> : s === "wrong" ? <X className="h-4 w-4 text-danger-600" strokeWidth={2.5} /> : <Minus className="h-4 w-4 text-warning-600" strokeWidth={2.5} />}
        </span>
        <span className="min-w-0">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate text-[12px] font-semibold uppercase tracking-[0.06em] text-navy-600">{q.topic}</span>
            {hardForMost && <span className="rounded-md bg-warning-50 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-warning-700 ring-1 ring-inset ring-warning-500/25">Hard for most</span>}
          </span>
          {/* Small screens: difficulty and cohort under the topic. */}
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 lg:hidden">
            <span className={cn("text-[12px]", DIFF_CLASS[q.difficulty])}>{DIFF_LABEL[q.difficulty]}</span>
            <CohortBar c={cohort} />
          </span>
        </span>
        <span className={cn("hidden text-[13px] lg:block", DIFF_CLASS[q.difficulty])}>{DIFF_LABEL[q.difficulty]}</span>
        <span className="hidden lg:block">
          <CohortBar c={cohort} />
        </span>
        <AnswerBoxes q={q} s={s} />
        <ChevronDown className={cn("h-4 w-4 text-navy-400 transition-transform", open && "rotate-180")} />
      </button>

      {open && <QuestionCard q={q} s={s} cohort={cohort} />}
    </div>
  );
}
