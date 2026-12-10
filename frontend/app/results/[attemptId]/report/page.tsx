"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, PlayCircle, RotateCcw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type CompareSection } from "@/services/insights.service";
import { testService } from "@/services/test.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { greetingName } from "@/utils/format";
import { RetakeButton } from "@/components/results/RetakeButton";
import { cn } from "@/utils/cn";

const ACCENT = "#355c9e";
const pct = (v: number) => `${Math.round(v * 10) / 10}%`;
const bandText = (v: number) => (v >= 80 ? "text-emerald-700" : v >= 60 ? "text-amber-700" : "text-danger-600");

function Panel({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-navy-100 bg-white p-5 shadow-card no-hover sm:p-6", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-navy-100 pb-3">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-navy-400">{title}</h2>
        {aside && <span className="text-xs text-navy-400">{aside}</span>}
      </div>
      <div className="pt-4">{children}</div>
    </section>
  );
}

function SectionList({ items, empty }: { items: CompareSection[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-navy-400">{empty}</p>;
  return (
    <ul className="space-y-3">
      {items.slice(0, 6).map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2 font-semibold text-navy-900">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ACCENT }} />
            <span className="break-words sm:truncate">{s.name}</span>
          </span>
          <span className={cn("shrink-0 font-display font-bold tabular-nums", bandText(s.score))}>
            {s.correct} of {s.total}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** /results/[id]/report — one test against everyone who sat it: score vs peers, distribution, rank, sections, retake. */
export default function TestReportPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const { href } = useSite();
  const { user } = useAuth();
  const name = greetingName(user?.name ?? "") || "You";
  const { data: d, loading, error, reload } = useAsync(() => insightsService.compare(attemptId), [attemptId]);
  const { data: attempt } = useAsync(() => testService.get(attemptId), [attemptId]);

  return (
    <>
      <PageHeader title="Test report" description={d ? d.title : "How this test went, against everyone who sat it."} />
      <Link href={href(`/results/${attemptId}`)} className="-mt-2 mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> Back to result
      </Link>

      {loading ? (
        <div className="space-y-6">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={5} />
        </div>
      ) : error || !d ? (
        <ErrorState message={error?.message ?? "Couldn’t load this report."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          {/* Subject performance */}
          <Panel title="Subject performance">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold text-navy-900">{d.subject}</p>
              <p className={cn("font-display text-lg font-bold tabular-nums", bandText(d.score))}>{pct(d.score)}</p>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-navy-100">
              <div className="h-full rounded-full" style={{ width: `${Math.max(d.score > 0 ? 1 : 0, d.score)}%`, background: ACCENT }} />
            </div>
            <p className="mt-2 text-xs text-navy-500">
              {d.correct} of {d.questions} questions right
            </p>
          </Panel>

          {/* Focus next / strongest */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Focus next" aside={`${Math.min(6, d.focus.length)} of ${d.focus.length} sections, lowest first`}>
              <SectionList items={d.focus} empty="No mistakes in any section: well done." />
            </Panel>
            <Panel title="Strongest sections" aside={`${Math.min(6, d.strongest.length)} of ${d.strongest.length}, highest first`}>
              <SectionList items={d.strongest} empty="No section with right answers yet." />
            </Panel>
          </div>

          {/* Score vs peers / distribution */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Your score vs peers" aside={`${d.peers.count} ${d.peers.count === 1 ? "student" : "students"} sat this test`}>
              <ScoreVsPeers d={d} />
            </Panel>
            <Panel title="Score distribution" aside={`${d.peers.count} in the class`}>
              <Distribution d={d} name={name} />
            </Panel>
          </div>

          {/* Rank */}
          <Panel title="Rank distribution">
            <RankStrip position={d.rank.position} of={d.rank.of} name={name} />
          </Panel>

          {/* Sweep and retake */}
          <Panel title="Sweep and retake">
            <div className="space-y-3">
              <Link href={href("/dashboard/performance?view=detailed")} className="group flex items-center justify-between gap-4 rounded-xl bg-navy-50 p-4 transition hover:bg-accent-50">
                <div>
                  <p className="font-semibold text-navy-900">
                    {d.missed > 0 ? `Sweep the ${d.missed} ${d.missed === 1 ? "question" : "questions"} you missed` : "No questions missed"}
                  </p>
                  <p className="mt-0.5 text-sm text-navy-500">Go through the wrong and blank ones with their solutions, while the corrections are fresh, in the detailed report.</p>
                </div>
                <RotateCcw className="h-5 w-5 shrink-0 text-navy-400 group-hover:text-royal-700" />
              </Link>
              <RetakeButton
                attempt={attempt}
                trigger={(onClick) => (
                  <button type="button" onClick={onClick} className="group flex w-full items-center justify-between gap-4 rounded-xl bg-navy-50 p-4 text-left transition hover:bg-accent-50">
                    <div>
                      <p className="font-semibold text-navy-900">Sit the whole test again</p>
                      <p className="mt-0.5 text-sm text-navy-500">A second full attempt, best a week or more after the first. Your first attempt stays the score in this report.</p>
                    </div>
                    <PlayCircle className="h-5 w-5 shrink-0 text-navy-400 group-hover:text-royal-700" />
                  </button>
                )}
              />
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}

/** A 0–100 track with the student ("You") and the class average marked, then lowest / average / highest. */
function ScoreVsPeers({ d }: { d: { score: number; peers: { lowest: number; average: number; highest: number } } }) {
  const { lowest, average, highest } = d.peers;
  const span = Math.max(1, highest - lowest);
  // The track runs from the lowest to the highest score in the class.
  const at = (v: number) => `${Math.min(100, Math.max(0, ((v - lowest) / span) * 100))}%`;
  return (
    <div>
      <div className="relative mx-3 mt-8 h-2.5 rounded-full bg-navy-100">
        <span className="absolute -top-6 -translate-x-1/2 whitespace-nowrap text-xs text-navy-500" style={{ left: at(average) }}>
          Avg {pct(average)}
        </span>
        <span className="absolute -top-1.5 h-5 w-0.5 -translate-x-1/2 rounded-full bg-navy-700" style={{ left: at(average) }} aria-hidden />
        <span
          className="absolute top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-soft"
          style={{ left: at(d.score), background: ACCENT }}
        >
          You
        </span>
      </div>
      <div className="mx-3 mt-3 flex justify-between text-xs text-navy-400">
        <span>{pct(lowest)}</span>
        <span>{pct(highest)}</span>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { l: "Your score", v: d.score, c: "text-[#355c9e]" },
          { l: "Lowest", v: lowest, c: "text-navy-900" },
          { l: "Average", v: average, c: "text-navy-900" },
          { l: "Highest", v: highest, c: "text-emerald-700" },
        ].map((x) => (
          <div key={x.l}>
            <dd className={cn("font-display text-2xl font-bold tabular-nums", x.c)}>{pct(x.v)}</dd>
            <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-navy-400">{x.l}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Students per 20% band, the student's band highlighted. */
function Distribution({ d, name }: { d: { distribution: { label: string; count: number }[]; myBand: number }; name: string }) {
  const max = Math.max(1, ...d.distribution.map((b) => b.count));
  const mine = d.distribution[d.myBand];
  return (
    <div>
      <div className="flex h-36 items-end gap-2">
        {d.distribution.map((b, i) => (
          <div key={b.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <span className={cn("text-sm font-semibold tabular-nums", i === d.myBand ? "text-[#355c9e]" : "text-navy-600")}>{b.count}</span>
            <div className={cn("w-full rounded-t-md", i === d.myBand ? "bg-[#355c9e]" : "bg-navy-200")} style={{ height: `${Math.max(3, (b.count / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {d.distribution.map((b) => (
          <span key={b.label} className="flex-1 text-center text-[11px] text-navy-400">
            {b.label}
          </span>
        ))}
      </div>
      {mine && (
        <p className="mt-4 text-sm text-navy-600">
          {name === "You" ? "You are" : `${name} is`} in the {mine.label} band{mine.count > 1 ? ` with ${mine.count - 1} ${mine.count - 1 === 1 ? "other" : "others"}` : ""}.
        </p>
      )}
    </div>
  );
}

/** Rank 1 on the left, last on the right; the student's place highlighted (dots stand for groups when the class is large). */
function RankStrip({ position, of, name }: { position: number; of: number; name: string }) {
  const dots = Math.min(of, 24);
  const mineDot = of <= 1 ? 0 : Math.round(((position - 1) / (of - 1)) * (dots - 1));
  return (
    <div>
      <p className="text-sm text-navy-600">
        Rank 1 on the left, rank {of} on the right. {name === "You" ? "You are" : `${name} is`} rank <b className="text-navy-900">{position}</b> of {of}.
      </p>
      <div className="relative mt-5 flex items-center justify-between px-1">
        <span className="absolute inset-x-1 top-1/2 h-px bg-navy-100" aria-hidden />
        {Array.from({ length: dots }, (_, i) =>
          i === mineDot ? (
            <span key={i} className="relative z-10 h-5 w-5 rounded-full ring-4 ring-[#355c9e]/15" style={{ background: ACCENT }} aria-label={`${name}, rank ${position}`} />
          ) : (
            <span key={i} className="relative z-10 h-3 w-3 rounded-full bg-navy-200" aria-hidden />
          ),
        )}
      </div>
      <div className="mt-3 flex justify-between text-xs text-navy-400">
        <span>Rank 1</span>
        {of > 2 && <span>Rank {Math.ceil(of / 2)}</span>}
        <span>Rank {of}</span>
      </div>
      <div className="mt-4 flex gap-5 text-xs text-navy-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-navy-200" /> Other students
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: ACCENT }} /> {name}
        </span>
      </div>
    </div>
  );
}
