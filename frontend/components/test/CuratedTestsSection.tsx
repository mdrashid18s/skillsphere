"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Award,
  Clock,
  Crown,
  FileText,
  Lock,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useSite } from "@/contexts/SiteContext";
import { useToast } from "@/contexts/ToastContext";
import {
  managedTestService,
  type PublishedTestItem,
  type StudentTestStatus,
  type TestWiseLeaderboard,
} from "@/services/managedTest.service";
import { ApiError } from "@/types/api";
import { Button, ButtonLink } from "@/components/common/Button";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge, DifficultyBadge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { TestBriefing } from "./TestBriefing";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { enterFullscreen, exitFullscreen } from "@/utils/fullscreen";
import { formatDate, formatDuration } from "@/utils/format";
import { cn } from "@/utils/cn";

const STATUS_META: Record<StudentTestStatus, { label: string; tone: "success" | "warning" | "neutral" | "danger" | "accent" }> = {
  available: { label: "Available", tone: "success" },
  in_progress: { label: "In Progress", tone: "accent" },
  completed: { label: "Completed", tone: "neutral" },
  locked: { label: "Locked", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  upcoming: { label: "Upcoming", tone: "neutral" },
};

function TestAccessCard({
  item,
  compact,
  onStartPrompt,
  onViewRanks,
}: {
  item: PublishedTestItem;
  compact?: boolean;
  onStartPrompt: (item: PublishedTestItem) => void;
  onViewRanks: (item: PublishedTestItem) => void;
}) {
  const { href } = useSite();
  const st = STATUS_META[item.studentStatus];
  const isFree = item.accessType === "free";

  return (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col justify-between gap-3 rounded-2xl border bg-white p-3.5 transition sm:gap-4 sm:p-4",
        item.studentStatus === "available" || item.studentStatus === "in_progress"
          ? "border-navy-100 shadow-card hover:border-royal-200 hover:shadow-soft"
          : "border-navy-100/90 bg-surface/30",
      )}
    >
      <div className="space-y-2.5">
        {/* Phones: all the pills in one wrapping row; tablets up: status + level left, access right. */}
        <div className="flex flex-wrap items-center gap-1.5 sm:justify-between sm:gap-2">
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-1.5">
            <Badge tone={st.tone}>{st.label}</Badge>
            <DifficultyBadge difficulty={item.level} />
          </div>
          {isFree ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-semibold text-success-700">
              <Sparkles className="h-3 w-3" /> Free
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-royal-50 px-2 py-0.5 text-[11px] font-semibold text-royal-700">
              <Crown className="h-3 w-3" /> {item.activePlanName ?? "Paid Plan"}
            </span>
          )}
        </div>

        <div>
          <h4 className="break-words font-display text-[14px] font-bold leading-snug text-navy-900 sm:text-[15px]">{item.title}</h4>
          {!compact && item.description && <p className="mt-1 line-clamp-2 text-xs text-navy-500">{item.description}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-600">
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3.5 w-3.5 text-navy-400" />
            <b>{item.totalQuestions}</b> Qs
          </span>
          <span className="inline-flex items-center gap-1">
            <Award className="h-3.5 w-3.5 text-navy-400" />
            <b>{item.maxMarks}</b> marks
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-navy-400" />
            <b>{item.durationMinutes}</b> min
          </span>
          {item.maxAttempts !== null && (
            <span className="text-navy-500">
              Attempts: <b className="text-navy-800">{item.attemptsUsed}</b>/{item.maxAttempts}
            </span>
          )}
        </div>

        {!compact && (
          <p className="text-[11px] text-navy-400">
            Subjects: <span className="font-medium text-navy-600">{item.subjects.join(", ")}</span> · +{item.marksPerQuestion} / -{item.negativeMarks} marking
          </p>
        )}

        {item.bestPercent !== null && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-xl bg-success-50/70 px-2.5 py-1.5 text-xs sm:px-3">
            <span className="font-medium text-success-800">Best Score</span>
            <span className="font-bold tabular-nums text-success-900">
              {item.bestScore} / {item.maxMarks} ({item.bestPercent}%)
            </span>
          </div>
        )}

        {!isFree && item.studentStatus === "locked" && item.requiredPlans.length > 0 && (
          <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-[11px] text-amber-900">
            Included in: <b>{item.requiredPlans.map((p) => p.name).join(", ")}</b>
          </p>
        )}

        {item.studentStatus === "expired" && (
          <p className="rounded-xl border border-danger-200 bg-danger-50/70 px-3 py-1.5 text-[11px] text-danger-800">
            {item.availableUntil ? `Expired on ${formatDate(item.availableUntil)}` : "Your paid subscription for this test has expired."}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-navy-100/80 pt-3">
        {item.studentStatus === "in_progress" && item.activeAttemptId && (
          <ButtonLink href={href(`/test/${item.activeAttemptId}`)} size="sm" variant="accent" className="flex-1" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
            Resume Test
          </ButtonLink>
        )}

        {item.studentStatus === "available" && (
          <Button size="sm" variant="accent" className="flex-1" onClick={() => onStartPrompt(item)} leftIcon={item.completedCount > 0 ? <RotateCcw className="h-3.5 w-3.5" /> : <PlayCircle className="h-3.5 w-3.5" />}>
            {item.completedCount > 0 ? "Retake Test" : "Start Test"}
          </Button>
        )}

        {(item.studentStatus === "locked" || item.studentStatus === "expired") && (
          <ButtonLink href={href("/subscription")} size="sm" variant="outline" className="flex-1" leftIcon={<Lock className="h-3.5 w-3.5" />}>
            {item.studentStatus === "expired" ? "Renew Plan" : "Unlock with Plan"}
          </ButtonLink>
        )}

        {item.studentStatus === "completed" && item.latestAttemptId && (
          <>
            <ButtonLink href={href(`/results/${item.latestAttemptId}`)} size="sm" variant="outline" className="flex-1">
              View Result
            </ButtonLink>
            {isFree && (
              <ButtonLink href={href("/subscription")} size="sm" variant="accent">
                Upgrade
              </ButtonLink>
            )}
          </>
        )}

        {item.completedCount > 0 && (
          <button
            type="button"
            onClick={() => onViewRanks(item)}
            title="Test leaderboard"
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-navy-200 bg-white px-2.5 text-xs font-semibold text-navy-700 transition hover:bg-surface"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-600" /> Ranks
          </button>
        )}
      </div>
    </div>
  );
}

export function CuratedTestsSection({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { href } = useSite();
  const toast = useToast();

  const { data, loading, error, reload } = useAsync(() => managedTestService.catalog(), []);
  const [selectedTest, setSelectedTest] = useState<PublishedTestItem | null>(null);
  const [starting, setStarting] = useState(false);

  const [rankTest, setRankTest] = useState<PublishedTestItem | null>(null);
  const [rankData, setRankData] = useState<TestWiseLeaderboard | null>(null);
  const [rankLoading, setRankLoading] = useState(false);

  // "Start Test" opens the full-screen instructions (full screen starts here when the course uses screen lock).
  const openBriefing = (item: PublishedTestItem) => {
    if (item.integrity?.screenLock !== false) void enterFullscreen();
    setSelectedTest(item);
  };
  const closeBriefing = useCallback(() => {
    setSelectedTest(null);
    exitFullscreen();
  }, []);

  const handleStartConfirm = async () => {
    if (!selectedTest) return;
    setStarting(true);
    if (selectedTest.integrity?.screenLock !== false) void enterFullscreen();
    // On success the instructions stay up with "Starting…" until the exam screen replaces them, so the
    // student never sees the list again for a moment (which looked as if the site had hung).
    try {
      const attempt = await managedTestService.startForStudent(selectedTest.id);
      router.push(href(`/test/${attempt.id}`));
    } catch (err) {
      if (err instanceof ApiError && err.code === "attempt_in_progress") {
        const activeId = err.errors.attemptId?.[0];
        if (activeId) {
          toast.info("You already have a test running — resuming it now.");
          router.push(href(`/test/${activeId}`));
          return;
        }
      }
      exitFullscreen();
      setStarting(false);
      toast.error(err instanceof Error ? err.message : "Could not start this test.");
    }
  };

  const openRanks = async (item: PublishedTestItem) => {
    setRankTest(item);
    setRankLoading(true);
    setRankData(null);
    try {
      const res = await managedTestService.leaderboardForStudent(item.id);
      setRankData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load test rankings.");
      setRankTest(null);
    } finally {
      setRankLoading(false);
    }
  };

  if (loading && !data) return <CardSkeleton lines={5} />;
  if (error || !data) return <ErrorState message={error?.message ?? "Couldn't load published tests."} onRetry={reload} />;

  const freeTests = compact ? data.freeTests.slice(0, 5) : data.freeTests;
  const paidTests = compact ? data.paidTests.slice(0, 3) : data.paidTests;
  const showUpgradePrompt =
    data.freeTests.length > 0 &&
    data.freeTests.every((t) => t.studentStatus === "completed") &&
    data.summary.paidLocked > 0;

  return (
    <div className="space-y-6">
      {/* Free Tests Section */}
      <Card>
        <CardHeader
          title="Free Tests"
          subtitle={`All registered students get the exact same curated Free Tests (${data.summary.freeAvailable} available · ${data.summary.freeCompleted} attempted)`}
          action={
            compact ? (
              <Link href={href("/test/start")} className="inline-flex items-center gap-1 text-[13px] font-medium text-royal-700 hover:text-royal-900">
                All tests <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Badge tone="success">
                <Sparkles className="mr-1 h-3 w-3" /> {data.freeTests.length} Free Tests
              </Badge>
            )
          }
        />
        <CardBody>
          {freeTests.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No Free Tests published yet"
              description="Once an Admin publishes Free Tests, they will automatically appear here for all students."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {freeTests.map((t) => (
                <TestAccessCard key={t.id} item={t} compact={compact} onStartPrompt={openBriefing} onViewRanks={openRanks} />
              ))}
            </div>
          )}

          {showUpgradePrompt && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-royal-200 bg-royal-50/70 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5 text-navy-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-royal-700" />
                <span>You have completed your Free Tests! Upgrade to a Paid Plan to unlock more full-syllabus tests & leaderboards.</span>
              </div>
              <ButtonLink href={href("/subscription")} size="sm" variant="accent">
                Explore Plans →
              </ButtonLink>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Paid Plan Tests Section */}
      {(paidTests.length > 0 || !compact) && (
        <Card>
          <CardHeader
            title="Paid Plan Tests"
            subtitle="Subscriber-exclusive centralized tests unlocked automatically with an active, unexpired subscription."
            action={
              <Link href={href("/subscription")} className="inline-flex items-center gap-1 text-[13px] font-semibold text-royal-700 hover:text-royal-900">
                <Crown className="h-3.5 w-3.5" /> Manage Plans
              </Link>
            }
          />
          <CardBody>
            {paidTests.length === 0 ? (
              <EmptyState
                icon={<Crown className="h-5 w-5" />}
                title="No Paid Plan tests published for your course yet"
                description="Check back soon or browse subscription packages for full practice sets and PYQs."
                action={
                  <ButtonLink href={href("/subscription")} variant="outline" size="sm">
                    View Subscription Plans
                  </ButtonLink>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                {paidTests.map((t) => (
                  <TestAccessCard key={t.id} item={t} compact={compact} onStartPrompt={openBriefing} onViewRanks={openRanks} />
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Full-screen instructions, the same screen as plan / topic tests; marking and rules come from this test's own settings. */}
      {selectedTest && (
        <TestBriefing
          labels={{}}
          heading={selectedTest.title}
          description={selectedTest.description}
          details={[
            { k: "Test type", v: selectedTest.accessType === "free" ? "Free test" : `Plan test${selectedTest.activePlanName ? ` · ${selectedTest.activePlanName}` : ""}` },
            { k: "Course", v: selectedTest.courseName },
            { k: selectedTest.subjects.length > 1 ? "Subjects" : "Subject", v: selectedTest.subjects.join(", ") },
            { k: "Difficulty", v: selectedTest.level.charAt(0).toUpperCase() + selectedTest.level.slice(1) },
            ...(selectedTest.maxAttempts !== null ? [{ k: "Attempts left", v: `${selectedTest.attemptsLeft ?? 0} of ${selectedTest.maxAttempts}` }] : []),
          ]}
          note={null}
          extraRules={[
            "Every student gets the same questions in the same order, with the same marking.",
            ...(selectedTest.maxAttempts !== null
              ? [
                  <>
                    You can take this test <b>{selectedTest.maxAttempts}</b> {selectedTest.maxAttempts === 1 ? "time" : "times"} in all; you have <b>{selectedTest.attemptsLeft ?? 0}</b> left.
                  </>,
                ]
              : []),
          ]}
          config={{
            totalQuestions: selectedTest.totalQuestions,
            durationMinutes: selectedTest.durationMinutes,
            marksPerQuestion: selectedTest.marksPerQuestion,
            negativeMarks: selectedTest.negativeMarks,
          }}
          screenLock={selectedTest.integrity?.screenLock !== false}
          maxWarnings={selectedTest.integrity?.maxWarnings ?? 3}
          starting={starting}
          onBegin={() => void handleStartConfirm()}
          onCancel={closeBriefing}
        />
      )}

      {/* Test-Wise Leaderboard Modal */}
      <Modal
        open={Boolean(rankTest)}
        onClose={() => setRankTest(null)}
        title={rankTest ? `Rankings · ${rankTest.title}` : "Test Rankings"}
        description="Free and paid students competing on this exact same published test (best valid submission per student)."
        size="lg"
      >
        {rankLoading ? (
          <CardSkeleton lines={5} className="border-0 shadow-none" />
        ) : !rankData || rankData.rows.length === 0 ? (
          <EmptyState
            icon={<Trophy className="h-5 w-5" />}
            title="No ranked submissions yet"
            description="Submit this test to appear on its leaderboard."
          />
        ) : (
          <div className="space-y-3">
            {rankData.me && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-royal-200 bg-royal-50/70 px-4 py-2.5 text-sm">
                <span className="font-semibold text-navy-900">
                  Your Rank: <b className="text-royal-700">#{rankData.me.rank}</b> of {rankData.participants}
                </span>
                <span className="font-semibold tabular-nums text-navy-700">
                  {rankData.me.score}/{rankData.me.maxScore} ({rankData.me.percentage}%) · {rankData.me.accuracy}% accuracy
                </span>
              </div>
            )}
            <div className="max-h-96 overflow-y-auto rounded-xl border border-navy-100">
              <table className="w-full text-sm">
                <thead className="sticky top-0 border-b border-navy-100 bg-surface text-left text-[11px] uppercase tracking-wider text-navy-500">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Rank</th>
                    <th className="px-3 py-2.5 font-semibold">Student</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Score</th>
                    <th className="px-3 py-2.5 text-right font-semibold">%</th>
                    <th className="hidden px-3 py-2.5 text-right font-semibold sm:table-cell">Accuracy</th>
                    <th className="hidden px-3 py-2.5 text-right font-semibold sm:table-cell">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {rankData.rows.map((r) => (
                    <tr key={`${r.rank}-${r.attemptId}`} className={cn(r.isMe && "bg-accent-50/80 font-semibold")}>
                      <td className="px-3 py-2 font-display font-bold text-navy-900">#{r.rank}</td>
                      <td className="px-3 py-2">
                        <span className="text-navy-900">{r.name}</span>
                        {r.isMe && <span className="ml-1.5 rounded-full bg-accent-400 px-1.5 py-0.5 text-[10px] font-bold text-white">You</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-navy-800">
                        {r.score}/{r.maxScore}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-royal-700">{r.percentage}%</td>
                      <td className="hidden px-3 py-2 text-right tabular-nums text-navy-600 sm:table-cell">{r.accuracy}%</td>
                      <td className="hidden px-3 py-2 text-right tabular-nums text-navy-500 sm:table-cell">{formatDuration(r.timeTakenSeconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
