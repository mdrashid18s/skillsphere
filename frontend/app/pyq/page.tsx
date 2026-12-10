"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { Clock, Crown, Download, ExternalLink, FileClock, FileQuestion, Loader2, Lock, PlayCircle, UserRound } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/contexts/ToastContext";
import { pyqService, type PyqSubject } from "@/services/extras.service";
import { testService } from "@/services/test.service";
import type { TestSelection } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";
import { ApiError } from "@/types/api";
import { accessToast } from "@/utils/testAccess";
import { track } from "@/utils/tracker";
import { enterFullscreen, exitFullscreen } from "@/utils/fullscreen";
import { buildPyqPdf } from "@/utils/pyqPdf";
import { cn } from "@/utils/cn";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Button, ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { Modal } from "@/components/common/Modal";
import { TestBriefing } from "@/components/test/TestBriefing";
import { subjectVisual } from "@/components/common/SubjectVisual";

/** Questions and minutes of one year's paper (shorter only when that year has fewer questions). */
function paperOf(subject: PyqSubject, count: number): { questions: number; minutes: number } {
  const questions = Math.min(subject.paperQuestions, count);
  return { questions, minutes: Math.max(5, Math.ceil((subject.paperMinutes * questions) / Math.max(1, subject.paperQuestions))) };
}

/**
 * Previous Year Questions: one paper per subject per year (subjects are never mixed), for the course
 * chosen in My Profile only. Pick a subject, then a year: open or download its PDF, or attempt it as
 * a timed test. Intermediate & Advance plans unlock the papers.
 */
export default function PyqPage() {
  const router = useRouter();
  const { href } = useSite();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => pyqService.list(), []);

  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [includeSolutions, setIncludeSolutions] = useState(true);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);
  const [briefingYear, setBriefingYear] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [inProgressId, setInProgressId] = useState<string | null>(null);

  const openedUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = openedUrls.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const course = data?.selected ?? null;
  const subjects = course?.subjects ?? [];
  const subject = useMemo(() => subjects.find((s) => s.id === subjectId) ?? subjects.find((s) => s.id === data?.selectedSubjectId) ?? subjects[0] ?? null, [subjects, subjectId, data?.selectedSubjectId]);
  const unlocked = !!course?.unlocked;
  const minQuestions = data?.testMeta?.minQuestions ?? 1;

  const upgradeHref = course?.upgradePlanId ? `/subscription?plan=${course.upgradePlanId}` : "/subscription";

  /** Build the year's PDF (that subject only) and open it in a new tab or download it. */
  const openPdf = async (year: number, mode: "tab" | "download") => {
    if (!course || !subject || !unlocked) return;
    // Open the tab now, inside the click, so the browser doesn't block it.
    const win = mode === "tab" ? window.open("", "_blank") : null;
    if (win) {
      win.document.title = `Preparing ${subject.name} ${year} PYQ…`;
      win.document.body.innerHTML = '<div style="font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;color:#18202F;background:#F7F8FA;">Preparing your PYQ paper…</div>';
    }
    setPdfBusy(`${year}:${mode}`);
    try {
      const res = await pyqService.list({ subjectId: subject.id, year });
      if (!res.questions.length) {
        win?.close();
        toast.info("This paper has no questions yet");
        return;
      }
      const { blob, fileName } = await buildPyqPdf({ courseName: course.name, year, subjectName: subject.name, questions: res.questions, includeSolutions });
      const url = URL.createObjectURL(blob);
      openedUrls.current.push(url);
      if (win && !win.closed) {
        win.location.href = url;
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (mode === "tab") toast.info("PDF downloaded", "Your browser blocked the new tab, so the PDF was downloaded instead.");
      }
    } catch (e) {
      win?.close();
      toast.error("Couldn’t prepare the PDF", e instanceof Error ? e.message : undefined);
    } finally {
      setPdfBusy(null);
    }
  };

  const briefingInfo = useMemo(() => {
    if (!subject || briefingYear === null) return null;
    const count = subject.years.find((y) => y.year === briefingYear)?.count ?? 0;
    const p = paperOf(subject, count);
    const config: TestSummaryConfig = {
      totalQuestions: p.questions,
      durationMinutes: p.minutes,
      marksPerQuestion: data?.testMeta?.marksPerQuestion ?? 4,
      negativeMarks: data?.testMeta?.negativeMarks ?? 1,
      maxWarnings: data?.testMeta?.maxWarnings ?? 3,
      screenLock: data?.testMeta?.screenLock ?? true,
    };
    return config;
  }, [subject, briefingYear, data?.testMeta]);

  const openBriefing = (year: number) => {
    if (data?.testMeta?.screenLock !== false) void enterFullscreen();
    setBriefingYear(year);
  };
  const closeBriefing = () => {
    setBriefingYear(null);
    exitFullscreen();
  };

  const startTest = async () => {
    if (!course || !subject || briefingYear === null) return;
    if (data?.testMeta?.screenLock !== false) void enterFullscreen();
    setStarting(true);
    const sel: TestSelection =
      course.category === "class"
        ? { category: "class", classId: course.id, boardId: data?.testMeta?.boardId ?? undefined, subjectId: subject.id, mode: "pyq", year: String(briefingYear) }
        : { category: "entrance", examId: course.id, subjectId: subject.id, mode: "pyq", year: String(briefingYear) };
    try {
      const attempt = await testService.start(sel);
      track({ category: "test", action: "start", status: "success", label: attempt.title, data: { attemptId: attempt.id, mode: "pyq", year: briefingYear } });
      if (attempt.access) {
        const msg = accessToast(attempt.access);
        if (msg.last) toast.warning(msg.title, msg.body);
        else toast.info(msg.title, msg.body, 6000);
      }
      router.push(href(`/test/${attempt.id}`));
    } catch (e) {
      setStarting(false);
      setBriefingYear(null);
      if (e instanceof ApiError && e.code === "attempt_in_progress") {
        setInProgressId(e.errors.attemptId?.[0] ?? null);
        return;
      }
      exitFullscreen();
      if (e instanceof ApiError && (e.code === "pyq_requires_upgrade" || e.code === "subscription_required")) {
        toast.error("Intermediate or Advance plan required", e.message);
        const planId = e.errors.planId?.[0] ?? course.upgradePlanId;
        router.push(planId ? `/subscription?plan=${planId}` : "/subscription");
      } else {
        toast.error("Couldn’t start the PYQ test", e instanceof Error ? e.message : undefined);
      }
    }
  };

  return (
    <>
      <PageHeader
        title="Previous Year Questions"
        description={course ? `${course.name} papers, year by year — one subject at a time.` : "Year-wise papers for your class or exam."}
        action={
          course && (
            <ButtonLink href={href("/profile")} variant="outline" size="sm" leftIcon={<UserRound className="h-4 w-4" />} title="Your course is chosen in My Profile">
              {course.name} · Change course
            </ButtonLink>
          )
        }
      />

      {loading && !data ? (
        <div className="space-y-4">
          <CardSkeleton lines={2} />
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <CardSkeleton key={i} lines={3} />
            ))}
          </div>
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load the papers."} onRetry={reload} />
      ) : !course ? (
        <EmptyState
          icon={<FileClock className="h-5 w-5" />}
          title="Choose your class or exam first"
          description="Previous year papers are shown for the course you pick in My Profile."
          action={
            <ButtonLink href={href("/profile")} size="sm">
              Go to My Profile
            </ButtonLink>
          }
        />
      ) : !subjects.length || !subject ? (
        <EmptyState icon={<FileClock className="h-5 w-5" />} title={`No ${course.name} papers yet`} description="Previous year papers for your course will appear here soon." />
      ) : (
        <div className="space-y-5">
          {/* Subjects */}
          <div className="grid grid-cols-2 gap-2 pb-1 sm:flex sm:flex-wrap max-sm:[&>*:last-child:nth-child(odd)]:col-span-2" role="tablist" aria-label="Subjects">
            {subjects.map((s, i) => {
              const active = s.id === subject.id;
              const vis = subjectVisual(s, i);
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubjectId(s.id)}
                  className={cn(
                    "flex min-w-0 items-center gap-2.5 rounded-2xl border bg-white px-3 py-2.5 text-left transition sm:min-w-[180px] sm:shrink-0 sm:gap-3 sm:px-3.5 sm:py-3",
                    active ? "border-navy-900 shadow-soft ring-1 ring-navy-900" : "border-navy-100 hover:border-navy-300",
                  )}
                >
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl max-[359px]:hidden sm:h-10 sm:w-10", vis.chip)}>{vis.icon}</span>
                  <span className="min-w-0">
                    <span className="block break-words text-[13.5px] font-semibold leading-snug text-navy-900 sm:truncate sm:text-sm">{s.name}</span>
                    <span className="block text-xs text-navy-500">
                      {s.years.length} {s.years.length === 1 ? "paper" : "papers"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* The subject's paper pattern */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-white px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-navy-900">
                {course.name} · {subject.name}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-500">
                <span className="inline-flex items-center gap-1">
                  <FileQuestion className="h-3.5 w-3.5" /> {subject.paperQuestions} questions per paper
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {subject.paperMinutes} min
                </span>
                {data.testMeta && (
                  <span>
                    +{data.testMeta.marksPerQuestion} correct{data.testMeta.negativeMarks ? ` · −${data.testMeta.negativeMarks} wrong` : " · no negative marking"}
                  </span>
                )}
              </p>
            </div>
            {unlocked && (
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-surface px-3 py-1.5 text-xs font-semibold text-navy-700">
                <input type="checkbox" checked={includeSolutions} onChange={(e) => setIncludeSolutions(e.target.checked)} className="h-3.5 w-3.5 rounded border-navy-300 accent-primary-700" />
                Answer key & solutions in the PDF
              </label>
            )}
          </div>

          {!unlocked && (
            <div className="flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600 ring-1 ring-inset ring-amber-200">
                  <Lock className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-navy-900">{course.hasBasicOnly ? "Your Basic plan doesn’t include PYQs" : `Unlock ${course.name} previous year papers`}</p>
                  <p className="mt-0.5 text-sm text-navy-600">Intermediate and Advance plans include every year’s paper as a PDF with solutions, and as a timed test.</p>
                </div>
              </div>
              <ButtonLink href={upgradeHref} className="shrink-0" leftIcon={<Crown className="h-4 w-4" />}>
                {course.hasBasicOnly ? "Upgrade plan" : "See plans"}
              </ButtonLink>
            </div>
          )}

          {/* One card per year */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
            {subject.years.map((y) => {
              const p = paperOf(subject, y.count);
              const canTest = unlocked && p.questions >= minQuestions;
              return (
                <div key={y.year} className={cn("flex min-w-0 flex-col rounded-2xl border bg-white p-3.5 transition sm:p-4", unlocked ? "border-navy-100 hover:border-navy-300 hover:shadow-soft" : "border-navy-100")}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-[10.5px] font-semibold uppercase tracking-wider text-navy-400 sm:text-[11px]">{subject.name}</p>
                      <p className="font-display text-[22px] font-bold leading-tight tracking-tight text-navy-900 sm:text-2xl">{y.year}</p>
                    </div>
                    {!unlocked && <Lock className="mt-1 h-4 w-4 shrink-0 text-navy-300" />}
                  </div>
                  {/* Phones: "50 Qs · 60 min" on one line. */}
                  <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-navy-500 sm:gap-x-3">
                    <span className="inline-flex items-center gap-1">
                      <FileQuestion className="h-3.5 w-3.5 shrink-0" />
                      <span className="sm:hidden">{p.questions} Qs</span>
                      <span className="hidden sm:inline">{p.questions} questions</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0" /> {p.minutes} min
                    </span>
                  </p>

                  {unlocked ? (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:items-center">
                      <Button size="sm" className="col-span-2 sm:flex-1" leftIcon={<PlayCircle className="h-4 w-4" />} disabled={!canTest} onClick={() => openBriefing(y.year)}>
                        Attempt
                      </Button>
                      <button
                        type="button"
                        onClick={() => void openPdf(y.year, "tab")}
                        disabled={!!pdfBusy}
                        title="Open the PDF in a new tab"
                        aria-label={`Open ${subject.name} ${y.year} PDF`}
                        className="grid h-8 w-full place-items-center sm:h-9 sm:w-9 rounded-xl border border-navy-200 text-navy-600 transition hover:bg-navy-50 disabled:opacity-50"
                      >
                        {pdfBusy === `${y.year}:tab` ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void openPdf(y.year, "download")}
                        disabled={!!pdfBusy}
                        title="Download the PDF"
                        aria-label={`Download ${subject.name} ${y.year} PDF`}
                        className="grid h-8 w-full place-items-center sm:h-9 sm:w-9 rounded-xl border border-navy-200 text-navy-600 transition hover:bg-navy-50 disabled:opacity-50"
                      >
                        {pdfBusy === `${y.year}:download` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      </button>
                    </div>
                  ) : (
                    <ButtonLink href={upgradeHref} size="sm" variant="outline" className="mt-3 px-2 sm:mt-4" leftIcon={<Lock className="h-3.5 w-3.5" />}>
                      Unlock paper
                    </ButtonLink>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <AnimatePresence>
        {briefingYear !== null && course && subject && (
          <TestBriefing
            labels={{
              category: course.name,
              class: course.category === "class" ? course.name : undefined,
              exam: course.category === "entrance" ? course.name : undefined,
              subject: subject.name,
              mode: "Previous Year Questions (PYQ)",
              year: String(briefingYear),
            }}
            config={briefingInfo}
            screenLock={briefingInfo?.screenLock !== false}
            maxWarnings={briefingInfo?.maxWarnings ?? 3}
            starting={starting}
            onBegin={() => void startTest()}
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
    </>
  );
}
