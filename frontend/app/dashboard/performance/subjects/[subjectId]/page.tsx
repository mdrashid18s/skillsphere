"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  ClipboardCheck,
  Gauge,
  Layers,
  ListChecks,
  PlayCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import { useAsync } from "@/hooks/useAsync";
import {
  insightsService,
  type ProgressBand,
  type SubjectTopic,
} from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import {
  BAND,
  pct,
  practiseHref,
} from "@/components/dashboard/SubjectPerformance";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { SERIES } from "@/components/charts/palette";
import { cn } from "@/utils/cn";

function BandColumn({
  col,
  index,
  list,
  subjectId,
}: {
  col: (typeof COLUMNS)[number];
  index: number;
  list: SubjectTopic[];
  subjectId: string;
}) {
  const pager = usePagination(list, 8);
  return (
    <section
      className={cn(
        "flex flex-col border-t-[3px] p-5",
        col.top,
        index > 0 && "border-l-0 lg:border-l lg:border-l-navy-100",
      )}
    >
      <h3 className="flex items-center gap-2 font-display text-base font-bold text-navy-900">
        <span className={cn("h-2.5 w-2.5 rounded-full", BAND[col.band].dot)} />
        {BAND[col.band].label}
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", col.badge)}>
          {list.length}
        </span>
      </h3>
      {list.length ? (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <ul className="mt-3 space-y-1">
            {pager.items.map((t) => (
              <TopicRow key={t.id} t={t} bar={col.bar} subjectId={subjectId} />
            ))}
          </ul>
          <PaginationBar
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPageChange={pager.setPage}
            className="mt-2 rounded-xl border border-navy-100 bg-surface/60 px-3 py-2"
          />
        </div>
      ) : (
        <p className="mt-3 text-sm text-navy-400">{col.empty}</p>
      )}
    </section>
  );
}

const COLUMNS: {
  band: ProgressBand;
  empty: string;
  bar: string;
  top: string;
  badge: string;
}[] = [
  {
    band: "proficient",
    empty: "No topic at 80% or more yet",
    bar: "bg-emerald-600",
    top: "border-t-emerald-600",
    badge: "bg-emerald-50 text-emerald-700",
  },
  {
    band: "progressing",
    empty: "Nothing in between",
    bar: "bg-amber-500",
    top: "border-t-amber-400",
    badge: "bg-amber-50 text-amber-700",
  },
  {
    band: "attention",
    empty: "No topic below 60%: well done",
    bar: "bg-danger-500",
    top: "border-t-danger-500",
    badge: "bg-danger-50 text-danger-700",
  },
];

/** A thin bar made of one or more coloured parts (widths in %). */
function Bar({ parts }: { parts: { width: number; className: string }[] }) {
  return (
    <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
      {parts.map((p, i) => (
        <span key={i} className={cn("h-full", parts.length === 1 && "rounded-full", p.className)} style={{ width: `${Math.max(0, Math.min(100, p.width))}%` }} />
      ))}
    </span>
  );
}

/** One figure (same content as the old card, without the box): icon and label, big value, bar and a short note. */
function StatLine({ icon, label, value, valueClass, bar, note }: { icon: ReactNode; label: string; value: string; valueClass?: string; bar?: ReactNode; note: ReactNode }) {
  return (
    <div className="flex flex-col p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-royal-50 text-royal-600 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        <p className="truncate text-[13px] font-medium text-navy-600">{label}</p>
      </div>
      <p className={cn("mt-4 font-display text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-navy-900", valueClass)}>{value}</p>
      <div className="min-h-4 flex-1" aria-hidden />
      <div className="border-t border-navy-100 pt-3.5">
        {bar}
        <p className="mt-1.5 text-[12px] text-navy-500">{note}</p>
      </div>
    </div>
  );
}

/**
 * One topic: accuracy bar in its band's colour, with the class average as a dark tick.
 * Opens the topic's wrong and unanswered questions from every test.
 */
function TopicRow({
  t,
  bar,
  subjectId,
}: {
  t: SubjectTopic;
  bar: string;
  subjectId: string;
}) {
  return (
    <li>
      <Link
        href={`/dashboard/performance/subjects/${subjectId}/topics/${t.id}`}
        className="group block rounded-xl px-2 py-2.5 transition hover:bg-navy-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words font-semibold text-navy-900 sm:truncate">{t.name}</p>
            <p className="text-xs text-navy-400">
              {t.tests} {t.tests === 1 ? "test" : "tests"} · {t.questions}{" "}
              {t.questions === 1 ? "question" : "questions"}
            </p>
          </div>
          <p className="flex shrink-0 items-center gap-1 font-display text-base font-bold tabular-nums text-navy-900">
            {pct(t.score)}
            <ChevronRight className="h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-navy-700" />
          </p>
        </div>
        <div
          className="relative mt-2 h-2 rounded-full bg-navy-100"
          title={
            t.classAverage !== null
              ? `Class average ${pct(t.classAverage)}`
              : "No class average yet"
          }
        >
          <div
            className={cn("h-full rounded-full", bar)}
            style={{
              width: `${Math.max(t.score > 0 ? 2 : 0, Math.min(100, t.score))}%`,
            }}
          />
          {/* Class average tick; until other students answer this topic, a light grey tick holds its place at 50%. */}
          {t.classAverage !== null ? (
            <span
              className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-navy-900"
              style={{ left: `${Math.min(100, Math.max(0, t.classAverage))}%` }}
              aria-label={`Class average ${pct(t.classAverage)}`}
            />
          ) : (
            <span
              className="absolute -top-1 left-1/2 h-4 w-0.5 -translate-x-1/2 rounded-full bg-navy-300"
              aria-hidden
            />
          )}
        </div>
      </Link>
    </li>
  );
}

/** /dashboard/performance/subjects/[id] — one subject: average, topics by band, each against the class average. */
export default function SubjectProgressPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const progress = useAsync(() => insightsService.progress(), []);
  const detail = useAsync(
    () => insightsService.progressSubject(subjectId),
    [subjectId],
  );

  const p = progress.data;
  const d = detail.data;
  const counts = (band: ProgressBand) =>
    d?.topics.filter((t) => t.band === band).length ?? 0;

  return (
    <>
      <PageHeader
        title={d ? d.subject.name : "Subject"}
        description="Every topic you have answered in this subject. Click a topic to see the questions you got wrong or left."
      />
      <Link
        href="/dashboard/performance"
        className="-mt-2 mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back to performance
      </Link>

      {/* Subject tabs */}
      {p && p.subjects.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {p.subjects.map((s, i) => {
            const on = s.id === subjectId;
            return (
              <Link
                key={s.id}
                href={`/dashboard/performance/subjects/${s.id}`}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition",
                  on
                    ? "border-accent-300 bg-accent-50 text-navy-900 ring-2 ring-accent-200"
                    : "border-navy-100 bg-white text-navy-700 hover:border-navy-300",
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: SERIES[i % SERIES.length] }}
                />
                {s.name}
                <span className={cn("tabular-nums", BAND[s.band].text)}>
                  {Math.round(s.score)}%
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {detail.loading ? (
        <div className="space-y-6">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={6} />
        </div>
      ) : detail.error || !d ? (
        <ErrorState
          message={detail.error?.message ?? "Couldn’t load this subject."}
          onRetry={detail.reload}
        />
      ) : (
        <div className="space-y-6">
          {/* The four figures side by side in one panel, separated by vertical lines (no separate cards). */}
          <div className="no-hover grid divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-white shadow-card sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x [&>*:nth-child(2)]:sm:border-l [&>*:nth-child(n+3)]:sm:border-t [&>*:nth-child(4)]:sm:border-l [&>*]:border-navy-100 [&>*:nth-child(n+3)]:xl:border-t-0">
            <StatLine
              icon={<Gauge />}
              label="Percentage"
              value={d.average === null ? "—" : pct(Math.round(d.average * 10) / 10)}
              valueClass={d.band ? BAND[d.band].text : undefined}
              bar={<Bar parts={[{ width: d.average ?? 0, className: d.band ? BAND[d.band].dot : "bg-navy-200" }]} />}
              note={d.band ? <span className={cn("font-semibold", BAND[d.band].text)}>{BAND[d.band].label}</span> : "No tests yet"}
            />
            <StatLine
              icon={<Layers />}
              label="Topics"
              value={String(d.topics.length)}
              bar={
                <Bar
                  parts={(["proficient", "progressing", "attention"] as const).map((b) => ({
                    width: d.topics.length ? (counts(b) / d.topics.length) * 100 : 0,
                    className: BAND[b].dot,
                  }))}
                />
              }
              note={`${counts("proficient")} proficient · ${counts("progressing")} progressing · ${counts("attention")} need attention`}
            />
            <StatLine
              icon={<ListChecks />}
              label="Questions attempted"
              value={String(d.questions)}
              bar={<Bar parts={[{ width: d.questionsTotal ? (d.questions / d.questionsTotal) * 100 : 0, className: "bg-royal-600" }]} />}
              note={d.questionsTotal ? `${d.questions} of ${d.questionsTotal} attempted · ${Math.round((d.questions / d.questionsTotal) * 100)}%` : `in ${d.subject.name}`}
            />
            <StatLine icon={<ClipboardCheck />} label="Tests completed" value={String(d.tests)} note={`with ${d.subject.name} in them`} />
          </div>

          {/* Topics by band */}
          {d.topics.length ? (
            <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card no-hover">
              <div className="grid grid-cols-1 lg:grid-cols-3">
                {COLUMNS.map((c, i) => (
                  <BandColumn
                    key={c.band}
                    col={c}
                    index={i}
                    list={d.topics.filter((t) => t.band === c.band)}
                    subjectId={d.subject.id}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-navy-100 px-5 py-3 text-xs text-navy-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />{" "}
                  Proficient 80+
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />{" "}
                  Progressing 60–79
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-danger-500" />{" "}
                  Needs attention below 60
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-0.5 rounded-full bg-navy-900" /> Class
                  average
                </span>
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-navy-200 bg-white p-8 text-center text-sm text-navy-500">
              Answer a few questions in a {d.subject.name} test to see your
              topics here.
            </p>
          )}

          {p && (
            <div className="flex justify-end">
              <ButtonLink
                href={practiseHref(p, d.subject.id)}
                variant="accent"
                className="font-bold"
                leftIcon={<PlayCircle className="h-4 w-4" />}
              >
                Practise {d.subject.name}
              </ButtonLink>
            </div>
          )}
        </div>
      )}
    </>
  );
}
