"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Clock3, FileSearch, FileText, ScrollText } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { resultService } from "@/services/result.service";
import { testLogService } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { StudentTitle } from "@/components/admin/TestLogParts";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { SelectMenu } from "@/components/common/SelectMenu";
import { ReviewQuestion } from "@/components/results/ReviewQuestion";
import { QuestionLangToggle } from "@/components/test/QuestionLang";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { scoreColor } from "@/utils/scoreColor";
import { formatDate, formatSpan } from "@/utils/format";
import { answerStatus } from "@/utils/answerKeys";
import { cn } from "@/utils/cn";
import type { ReviewedQuestion, TestResult } from "@/types/result";
import { useRouteParams } from "@/hooks/useRouteParams";

type Filter = "all" | "correct" | "wrong" | "skipped";

/** "Class 1 · Mathematics · Numbers" → "Mathematics · Numbers" when "Class 1" is already shown as a tag beside the name. */
const titleWithoutCourse = (title: string, courses?: string[]) => {
  for (const c of courses ?? []) {
    const lead = `${c} · `;
    if (title.toLowerCase().startsWith(lead.toLowerCase()) && title.length > lead.length) return title.slice(lead.length);
  }
  return title;
};
/** Partly right (multiple correct) is listed with the wrong ones, as in the result's count. */
const statusOf = (q: ReviewedQuestion): Exclude<Filter, "all"> => {
  const s = answerStatus(q);
  return s === "partial" ? "wrong" : s;
};

/**
 * Test Management → Test results → a test (also opened from Tests taken, Test logs and Student results):
 * the student's own result page, read as the student (read-only,
 * `viewAs`; see ViewAsStudent on the API), with the question paper and the student's answers.
 * `?student=` is the student's id token; without it, it is taken from the test log.
 */
export default function AdminAttemptResultPage() {
  return (
    <Suspense fallback={<CardSkeleton label="Loading result…" lines={8} />}>
      <AttemptResult />
    </Suspense>
  );
}

function AttemptResult() {
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  const router = useRouter();
  const param = useSearchParams().get("student") ?? "";
  const log = useAsync(() => testLogService.show(attemptId), [attemptId]);
  const who = log.data?.attempt.student ?? null;
  const student = param || who?.id || "";
  const { data: result, loading, error, reload } = useAsync(() => resultService.get(attemptId, student), [attemptId, student], !!student);
  const { user } = useAuth();

  const total = result ? result.correct + result.incorrect + result.unattempted : null;
  const waiting = (loading && !result) || (!student && log.loading);
  // This test's marks as a % of the maximum (a negative total counts as 0).
  const pct = result && result.maxScore ? (Math.max(0, result.score) / result.maxScore) * 100 : 0;

  return (
    <RequirePermission perm="test_logs">
      {/* Back to where the admin came from; a direct visit goes to the list of test results. */}
      <Link
        href="/dashboard/test-results"
        onClick={(e) => {
          if (window.history.length > 1) {
            e.preventDefault();
            router.back();
          }
        }}
        className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900 sm:mb-3"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      {waiting ? (
        <CardSkeleton label="Loading result…" lines={12} />
      ) : error || !result ? (
        <ErrorState message={error?.message ?? log.error?.message ?? "Result not found."} onRetry={student ? reload : log.reload} />
      ) : (
        <>
          {/* Whose result, the test and the score in one card, no dividers:
              top = the student (name, grey id, class) / the test's title / its date and time taken, with the marks ring on the right;
              bottom = marks %, Class-wise and how it was submitted, on one line across the whole card. */}
          <Card className="mb-3 overflow-hidden p-3 sm:p-4">
            <div className="flex items-center gap-3 sm:gap-5">
              <div className="min-w-0 flex-1">
                {log.loading && !who ? (
                  <p className="flex items-center gap-2 text-sm text-navy-500">
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-navy-100 border-t-navy-900" aria-hidden />
                    Loading student…
                  </p>
                ) : (
                  <StudentName who={who} href={who && can(user, "students") ? `/dashboard/students/${who.id}` : null} />
                )}
                <p className="mt-1.5 text-[13px] font-semibold leading-snug text-navy-900 sm:mt-2 sm:text-sm">{titleWithoutCourse(result.title, who?.courses)}</p>
                {/* Always under the title: when it was taken, then how long it took. */}
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-navy-400 sm:text-[13px]">
                  <span className="whitespace-nowrap">{formatDate(result.submittedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap" title={`Time taken, of ${Math.round(result.durationSeconds / 60)} min`}>
                    <Clock className="h-3.5 w-3.5 text-info-600" aria-hidden />
                    {formatSpan(result.timeTakenSeconds)}
                  </span>
                </p>
              </div>
              {/* Right: a small link to this test's step-by-step log, the marks ring under it. */}
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <Link
                  href={`/dashboard/test-logs/${attemptId}`}
                  title="Open this test's step-by-step log"
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-navy-100 bg-white px-2 py-0.5 text-[11px] font-semibold text-navy-600 transition hover:border-royal-200 hover:bg-royal-50 hover:text-royal-700"
                >
                  <ScrollText className="h-3 w-3" aria-hidden /> Test log
                </Link>
                <span className="sm:hidden">
                  <ScoreRing value={Math.max(0, result.score)} max={result.maxScore} size={58} stroke={6} scoreColored label={`/${result.maxScore}`} />
                </span>
                <span className="hidden sm:block">
                  <ScoreRing value={Math.max(0, result.score)} max={result.maxScore} size={72} stroke={7} scoreColored label={`/${result.maxScore}`} />
                </span>
              </div>
            </div>
            <div className="mt-2 flex flex-nowrap items-center gap-1.5 overflow-hidden">
              {/* Just the %: the marks (175/200) are already in the ring. */}
              <span className="shrink-0 whitespace-nowrap rounded-md bg-navy-50 px-2 py-0.5 font-display text-[11px] font-bold sm:text-xs" style={{ color: scoreColor(pct, 100) }}>
                {Number(pct.toFixed(1))}%
              </span>
              <Badge tone="primary" className="shrink-0 whitespace-nowrap px-2 text-[11px] sm:text-xs">{result.labels.category}</Badge>
              {/* How the test ended, in a word or two, right after Class-wise. */}
              {result.submitReason === "left_window" ? (
                <Badge tone="danger" className="shrink-0 whitespace-nowrap px-2 text-[11px] sm:text-xs" icon={<AlertTriangle className="h-3 w-3" />} title="Auto-submitted: left the test screen with no warnings left">
                  Left screen
                </Badge>
              ) : result.status === "auto_submitted" ? (
                <Badge tone="warning" className="shrink-0 whitespace-nowrap px-2 text-[11px] sm:text-xs" icon={<Clock3 className="h-3 w-3" />} title="Auto-submitted when the time ran out">
                  Time up
                </Badge>
              ) : (
                <Badge tone="success" className="shrink-0 whitespace-nowrap px-2 text-[11px] sm:text-xs" icon={<CheckCircle2 className="h-3 w-3" />} title="Submitted by the student">
                  Manually
                </Badge>
              )}
            </div>
          </Card>

          <QuestionPaper attemptId={attemptId} student={student} result={result} title={total != null ? `${total} ${total === 1 ? "Question" : "Questions"}` : "Questions"} />
        </>
      )}
    </RequirePermission>
  );
}

type Who = { id: string; code?: string; name: string; email: string; mobile: string | null; courses?: string[] } | null;

/** The student's name, grey ID and class / entrance (as on their tests page); it opens the student's profile (when allowed). */
function StudentName({ who, href }: { who: Who; href: string | null }) {
  const body = <StudentTitle name={who?.name ?? "Student"} code={who?.code} courses={who?.courses} nameClassName={cn(href && "group-hover:text-royal-700 group-hover:underline")} />;
  return href ? (
    <Link href={href} title="Open student profile" className="group block min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/40">
      {body}
    </Link>
  ) : (
    <div className="min-w-0">{body}</div>
  );
}

/** Every question of the test with the student's answer, the right answer and the explanation. */
function QuestionPaper({ attemptId, student, result, title }: { attemptId: string; student: string; result: TestResult; title: string }) {
  const { data, loading, error, reload } = useAsync(() => resultService.review(attemptId, student), [attemptId, student]);
  const [filter, setFilter] = useState<Filter>("all");
  const [topic, setTopic] = useState("all");

  const counts = useMemo(() => {
    const c = { all: 0, correct: 0, wrong: 0, skipped: 0 };
    (data ?? []).forEach((q) => {
      c.all++;
      c[statusOf(q)]++;
    });
    return c;
  }, [data]);
  const topics = useMemo(() => Array.from(new Set((data ?? []).map((q) => q.topic))), [data]);
  const list = useMemo(
    () => (data ?? []).filter((q) => (filter === "all" || filter === statusOf(q)) && (topic === "all" || q.topic === topic)),
    [data, filter, topic],
  );
  const pager = usePagination(list, 10);

  // Marks each group earned, from the test's own marking (partly right answers are counted with the wrong ones).
  const m = result.marks;
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
  const tabs: { k: Filter; label: string; short?: string; marks?: string; tone?: string }[] = [
    { k: "all", label: "All", marks: `${Math.max(0, result.score)}/${result.maxScore}` },
    { k: "wrong", label: "Incorrect", short: "Wrong", marks: m ? signed(m.fromWrong + m.fromPartial) : undefined, tone: "text-danger-600" },
    { k: "skipped", label: "Unattempted", short: "Skipped", tone: "text-warning-600" },
    { k: "correct", label: "Correct", marks: m ? signed(m.fromCorrect) : undefined, tone: "text-success-600" },
  ];

  // "20 Questions" on the left; the language switch and the topic filter at the far right of the same line.
  const heading = (
    <div className="mb-3 mt-4 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-2 font-display text-base font-semibold text-navy-900 sm:text-lg">
        <FileText className="h-4 w-4 shrink-0 text-navy-500" />
        <span className="truncate">{title}</span>
      </h2>
      {data && (
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <QuestionLangToggle available={data.some((q) => !!q.textHi)} />
          <SelectMenu
            size="sm"
            align="right"
            value={topic}
            onChange={(v) => {
              setTopic(v);
              pager.setPage(1);
            }}
            ariaLabel="Filter by topic"
            className="w-36 sm:w-44"
            buttonClassName="h-9 rounded-lg font-normal"
            options={[{ value: "all", label: "All topics" }, ...topics.map((s) => ({ value: s, label: s }))]}
          />
        </div>
      )}
    </div>
  );

  if (loading && !data) {
    return (
      <>
        {heading}
        <CardSkeleton label="Loading questions…" lines={10} />
      </>
    );
  }
  if (error) return (<>{heading}<ErrorState message={error.message} onRetry={reload} /></>);

  return (
    <>
      {heading}
      <div className="mb-4 rounded-2xl border border-navy-100 bg-white px-3 py-3 sm:px-4">
        <div className="-mx-1 flex items-center gap-0.5 overflow-x-auto px-1 [scrollbar-width:none] sm:gap-1 [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => (
            <button
              key={t.k}
              type="button"
              aria-pressed={filter === t.k}
              onClick={() => {
                setFilter(t.k);
                pager.setPage(1);
              }}
              className={cn("shrink-0 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[12.5px] font-medium transition min-[400px]:px-2 sm:px-3 sm:text-sm", filter === t.k ? "bg-primary-700 text-white" : "text-navy-600 hover:bg-navy-100")}
            >
              {t.short ? (<><span className="sm:hidden">{t.short}</span><span className="hidden sm:inline">{t.label}</span></>) : t.label} <span className={cn("ml-0.5 font-semibold sm:ml-1 tabular-nums", filter === t.k ? "text-white/80" : t.tone ?? "text-navy-500")}>{counts[t.k]}</span>
              {t.marks && <span className={cn("ml-1.5 hidden text-xs tabular-nums sm:inline", filter === t.k ? "text-white/60" : "text-navy-400")}>{`· ${t.marks}`}</span>}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<FileSearch className="h-5 w-5" />} title="Nothing in this filter" description="Try another filter to see more questions." />
      ) : (
        <div className="space-y-4">
          {pager.items.map((q) => (
            <ReviewQuestion key={q.id} q={q} admin />
          ))}
          <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <PaginationBar
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              pageSizeOptions={[10, 20, 50]}
              className="border-t-0"
            />
          </div>
        </div>
      )}
    </>
  );
}
