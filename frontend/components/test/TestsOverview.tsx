"use client";

import Link from "next/link";
import { ArrowRight, Crown, Lock, PlayCircle, Sparkles } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useSite } from "@/contexts/SiteContext";
import { managedTestService } from "@/services/managedTest.service";
import { Card, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

/**
 * Dashboard: only an overview of the Free and Paid Plan tests (how many, how many done / unlocked).
 * "Start test" opens the tests page, where every Free and Paid test is listed.
 */
export function TestsOverview() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => managedTestService.catalog(), []);

  if (loading && !data) return <CardSkeleton lines={2} />;
  if (error || !data) return <ErrorState message={error?.message ?? "Couldn't load your tests."} onRetry={reload} />;

  const s = data.summary;
  const running = [...data.freeTests, ...data.paidTests].find((t) => t.studentStatus === "in_progress" && t.activeAttemptId);
  const freeDone = s.freeTotal > 0 && s.freeAvailable === 0;
  const startHref = href("/test/start");

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Your tests"
        subtitle="Free tests for everyone, and tests that come with your plan."
        action={
          running ? (
            <ButtonLink href={href(`/test/${running.activeAttemptId}`)} size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
              Resume test
            </ButtonLink>
          ) : (
            <ButtonLink href={startHref} size="sm" leftIcon={<PlayCircle className="h-3.5 w-3.5" />}>
              Start test
            </ButtonLink>
          )
        }
      />
      <div className="grid grid-cols-2 divide-x divide-navy-100 border-t border-navy-100">
        <Link href={startHref} className="group relative flex min-w-0 flex-col items-start gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-surface/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5 sm:py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success-50 text-success-700 ring-1 ring-success-200/70">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-500 sm:text-[12px]">Free tests</p>
            <p className="mt-0.5 break-words font-display text-[17px] font-bold leading-snug tabular-nums text-navy-900 sm:text-xl">
              {freeDone ? "All done" : `${s.freeAvailable} available`}
            </p>
            <p className="text-xs text-navy-500">
              {s.freeCompleted} of {s.freeTotal} attempted
            </p>
          </div>
          <ArrowRight className="absolute right-3.5 top-4 h-4 w-4 shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-royal-600 sm:static" />
        </Link>

        <Link href={s.paidUnlocked > 0 ? startHref : href("/subscription")} className="group relative flex min-w-0 flex-col items-start gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-surface/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5 sm:py-4">
          <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1", s.paidUnlocked > 0 ? "bg-royal-50 text-royal-700 ring-royal-200/70" : "bg-navy-50 text-navy-500 ring-navy-200/70")}>
            {s.paidUnlocked > 0 ? <Crown className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-500 sm:text-[12px]">Paid plan tests</p>
            <p className="mt-0.5 break-words font-display text-[17px] font-bold leading-snug tabular-nums text-navy-900 sm:text-xl">
              {s.paidUnlocked > 0 ? `${s.paidUnlocked} unlocked` : s.paidTotal > 0 ? `${s.paidTotal} in plans` : "Buy a plan to unlock"}
            </p>
            <p className="text-xs text-navy-500">
              {s.paidUnlocked > 0
                ? s.paidExpired > 0
                  ? `${s.paidExpired} expired · renew to take them again`
                  : "Included in your plan"
                : freeDone
                  ? "Free tests are over — get a plan to continue"
                  : s.paidTotal > 0
                    ? "Unlock them with a plan"
                    : "See the plans for your course"}
            </p>
          </div>
          <ArrowRight className="absolute right-3.5 top-4 h-4 w-4 shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-royal-600 sm:static" />
        </Link>
      </div>
    </Card>
  );
}
