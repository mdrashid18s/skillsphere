"use client";

import { useEffect, useState } from "react";
import {
  AlarmClock,
  BookOpenCheck,
  Brain,
  CalendarCheck,
  CalendarOff,
  Clock3,
  Flame,
  Lightbulb,
  ListChecks,
  PlayCircle,
  Repeat,
  Sprout,
  Target,
  Trophy,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { streakService, type StreakSummary } from "@/services/streak.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useSite } from "@/contexts/SiteContext";
import { formatClock } from "@/utils/format";
import { cn } from "@/utils/cn";

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dateOnly = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const daysLabel = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Live "time left" until the streak ends; asks for fresh data when it reaches zero. */
function Countdown({ expiresAt, onExpire }: { expiresAt: string; onExpire: () => void }) {
  const end = new Date(expiresAt).getTime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= end) {
        window.clearInterval(id);
        onExpire();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [end, onExpire]);

  const left = Math.max(0, Math.floor((end - now) / 1000));
  const urgent = left < 6 * 3600;

  return (
    <span className={cn("font-display text-[28px] font-bold tabular-nums tracking-tight sm:text-[32px]", urgent ? "text-danger-600" : "text-navy-900")}>
      {formatClock(left)}
    </span>
  );
}

function StatusCard({ s, onExpire }: { s: StreakSummary; onExpire: () => void }) {
  const { href } = useSite();

  return (
    <Card className="tone-orange tint no-hover overflow-hidden">
      <CardBody className="grid gap-3 p-3.5 sm:gap-4 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset sm:h-14 sm:w-14 sm:rounded-2xl",
              s.isActive ? "bg-[var(--tone-bg)] text-[var(--tone-solid)] ring-[var(--tone-ring)]" : "bg-navy-50 text-navy-400 ring-navy-200",
            )}
          >
            <Flame className="h-5 w-5 sm:h-7 sm:w-7" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-navy-500 sm:text-[13px]">Current streak</p>
            <p className="font-display text-[24px] font-bold leading-tight tracking-tight text-navy-900 sm:text-[30px]">{daysLabel(s.days)}</p>
            <p className="text-[12px] leading-snug text-navy-500">{s.isActive ? "Your streak is active." : "No active streak right now."}</p>
          </div>
        </div>

        <div className="rounded-xl border border-navy-100 bg-white/80 p-3 sm:p-3.5">
          {s.isActive && s.expiresAt ? (
            <>
              <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-navy-600">
                <AlarmClock className="h-3.5 w-3.5 text-[var(--tone-solid)]" /> Time left to keep your streak
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <Countdown expiresAt={s.expiresAt} onExpire={onExpire} />
                <span className="text-[12px] text-navy-500">{`Ends ${dateTime(s.expiresAt)}`}</span>
              </div>
              {s.restDayToday && (
                <p className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-success-50 px-2.5 py-1 text-[12px] font-medium text-success-700">
                  <CalendarOff className="h-3.5 w-3.5" /> Sunday rest day — clock paused.
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-navy-700">Start a new streak</p>
                <p className="text-[12px] text-navy-500">Each test keeps it alive for 30 hours.</p>
              </div>
            </div>
          )}
          <ButtonLink href={href("/test/start")} size="sm" variant="primary" className="mt-2.5 w-full sm:w-auto" leftIcon={<PlayCircle className="h-4 w-4" />}>
            {s.isActive ? "Take today's test" : "Start a test"}
          </ButtonLink>
        </div>
      </CardBody>

      <dl className="grid grid-cols-2 border-t border-navy-100 sm:grid-cols-3 sm:divide-x sm:divide-navy-100 [&>div:nth-child(1)]:max-sm:border-r [&>div:nth-child(2)]:max-sm:order-last [&>div:nth-child(2)]:max-sm:col-span-2 [&>div:nth-child(2)]:max-sm:border-t [&>div]:border-navy-100">
        <div className="flex min-w-0 items-center gap-2 px-3.5 py-2 sm:gap-2.5 sm:px-4 sm:py-2.5">
          <Trophy className="h-4 w-4 shrink-0 text-gold-600" />
          <div className="min-w-0">
            <dt className="text-[11px] text-navy-500">Longest streak</dt>
            <dd className="text-[13px] font-semibold text-navy-900">{daysLabel(s.longestDays)}</dd>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2 px-3.5 py-2 sm:gap-2.5 sm:px-4 sm:py-2.5">
          <Clock3 className="h-4 w-4 shrink-0 text-info-600" />
          <div className="min-w-0">
            <dt className="text-[11px] text-navy-500">Last test</dt>
            <dd className="truncate text-[13px] font-semibold text-navy-900">{s.lastTestAt ? dateTime(s.lastTestAt) : "No tests yet"}</dd>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2 px-3.5 py-2 sm:gap-2.5 sm:px-4 sm:py-2.5">
          <CalendarCheck className="h-4 w-4 shrink-0 text-success-600" />
          <div className="min-w-0">
            <dt className="text-[11px] text-navy-500">Streak started</dt>
            <dd className="text-[13px] font-semibold text-navy-900">{s.startedAt ? dateOnly(s.startedAt) : "Not started"}</dd>
          </div>
        </div>
      </dl>
    </Card>
  );
}

const WHY = [
  { icon: Repeat, title: "A little every day beats cramming", body: "Short daily tests help you remember more than one long session before the exam." },
  { icon: Brain, title: "Topics stay fresh", body: "Seeing questions again after a day or two moves them into long-term memory." },
  { icon: Sprout, title: "It builds a study habit", body: "A visible streak makes it easier to sit down and practise, even on busy days." },
  { icon: Target, title: "You see steady progress", body: "Regular tests give your Skill Score and reports enough data to show real improvement." },
] as const;

const RULES = [
  { icon: Clock3, text: "Every test you complete keeps your streak alive for the next 30 hours." },
  { icon: CalendarOff, text: "Sunday is a rest day. Sunday hours are not counted, so a test on Saturday carries your streak into Monday." },
  { icon: AlarmClock, text: "If 30 hours pass without a completed test, your streak goes back to 0." },
  { icon: CalendarCheck, text: "Your streak counts days, not tests. Two tests on the same day count as one day." },
  { icon: BookOpenCheck, text: "Only submitted tests count. Tests from every class and exam count." },
  { icon: Clock3, text: "All times follow India time (IST)." },
] as const;

const TIPS = [
  "Pick a fixed time each day, for example right after school or coaching.",
  "A short chapter test is enough to keep your streak going.",
  "Check the timer on this page so your streak never runs out by surprise.",
  "Practising on Sunday is a bonus: the day still counts in your streak.",
] as const;

/** The practice streak: current status, why it matters and the rules. */
export default function StreakPage() {
  const { data, loading, error, reload } = useAsync(() => streakService.get(), []);

  return (
    <div className="space-y-3">
      <PageHeader title="Practice streak" description="Daily practice" />

      {loading && !data ? (
        <CardSkeleton lines={4} />
      ) : error || !data ? (
        <ErrorState message="We couldn't load your streak." onRetry={reload} />
      ) : (
        <StatusCard s={data} onExpire={reload} />
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="no-hover">
          <CardHeader title="Why keep a streak?" action={<Flame className="h-4 w-4 text-[#EA580C]" />} />
          <CardBody className="pt-2">
            <ul className="divide-y divide-navy-100">
              {WHY.map((w) => (
                <li key={w.title} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-navy-50 text-navy-700 ring-1 ring-inset ring-navy-200/80">
                    <w.icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-navy-900">{w.title}</p>
                    <p className="text-[12px] leading-snug text-navy-500">{w.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card className="no-hover">
          <CardHeader title="Streak rules" action={<ListChecks className="h-4 w-4 text-navy-500" />} />
          <CardBody className="pt-2">
            <ol className="space-y-2">
              {RULES.map((r, i) => (
                <li key={r.text} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-navy-900 text-[10.5px] font-bold text-white">{i + 1}</span>
                  <p className="text-[12.5px] leading-snug text-navy-700">{r.text}</p>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>

      <Card className="no-hover">
        <CardHeader title="Tips to keep it going" action={<Lightbulb className="h-4 w-4 text-warning-500" />} />
        <CardBody className="pt-2">
          <ul className="grid gap-2 sm:grid-cols-2">
            {TIPS.map((t) => (
              <li key={t} className="flex min-w-0 items-start gap-2 rounded-xl bg-surface px-3 py-2 text-[12.5px] leading-snug text-navy-700">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-500" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
