"use client";

import Link from "next/link";

import { useRouter } from "@/hooks/useNavRouter";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, Crown, Eye, FileText, Pencil, Sparkles, Trash2, Trophy, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { managedTestService } from "@/services/managedTest.service";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatStrip, StatStripItem } from "@/components/dashboard/StatStrip";
import { Card } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge, DifficultyBadge, StudentIdBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { OptionImage, QuestionImage } from "@/components/common/RichText";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatDate, formatDuration } from "@/utils/format";
import { cn } from "@/utils/cn";
import { useRouteParams } from "@/hooks/useRouteParams";

export default function AdminManagedTestDetailPage() {
  const { id } = useRouteParams<{ id: string }>();
  const toast = useToast();
  const detail = useAsync(() => managedTestService.get(id), [id]);
  const [tab, setTab] = useState<"participation" | "rankings" | "questions">("participation");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const confirm = useConfirm();
  const { user } = useAuth();
  // A student's row opens their page in Test Results (all their tests and results), for members who may see it.
  const seesResults = can(user, "results");
  const resultsHref = (studentId: string | undefined) => (seesResults && studentId ? `/dashboard/results/students/${studentId}` : null);

  const togglePublish = async () => {
    if (!detail.data) return;
    if (
      detail.data.test.status === "published" &&
      !(await confirm({
        title: `Unpublish "${detail.data.test.title}"?`,
        message: "Students will no longer see this test for new attempts. Past attempts and leaderboard scores stay.",
        confirmLabel: "Unpublish",
      }))
    )
      return;
    setBusy(true);
    try {
      if (detail.data.test.status === "published") {
        await managedTestService.unpublish(id);
        toast.success("Test unpublished.");
      } else {
        await managedTestService.publish(id);
        toast.success("Test published.");
      }
      detail.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change test status.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!detail.data) return;
    const ok = await confirm({
      title: `Delete "${detail.data.test.title}"?`,
      message: "Draft tests without attempts can be deleted permanently.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await managedTestService.remove(id);
      toast.success("Test deleted.");
      router.push("/dashboard/tests");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cannot delete this test.");
      setBusy(false);
    }
  };

  return (
    <RequirePermission perm="tests">
      <div className="mb-4">
        <Link href="/dashboard/tests" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </div>

      {detail.loading && !detail.data ? (
        <CardSkeleton label="Loading test…" lines={8} />
      ) : detail.error || !detail.data ? (
        <ErrorState message={detail.error?.message ?? "Test not found."} onRetry={detail.reload} />
      ) : (
        (() => {
          const { test, stats, questions, participation, leaderboard } = detail.data;
          // Ranking rows carry the attempt, not the student: find the student through the participation list.
          const studentOfAttempt = new Map(participation.map((p) => [p.attemptId, p.studentId]));
          return (
            <div className="space-y-4">
              <PageHeader
                title={test.title}
                // A short summary that fits on one line; the full description is in "Test details" just below.
                description={`${test.courseName} · ${test.totalQuestions} questions · ${test.durationMinutes} min · Max ${test.maxMarks} marks`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={test.status === "published" ? "success" : test.status === "draft" ? "warning" : "neutral"}>
                      {test.status.toUpperCase()}
                    </Badge>
                    <DifficultyBadge difficulty={test.level} />
                    {test.accessType === "free" ? (
                      <Badge tone="success">
                        <Sparkles className="mr-1 h-3 w-3" /> Free Access
                      </Badge>
                    ) : (
                      <Badge tone="accent">
                        <Crown className="mr-1 h-3 w-3" /> Paid Plans
                      </Badge>
                    )}
                    <ButtonLink
                      size="sm"
                      variant="outline"
                      href={`/dashboard/test-preview/${id}`}
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      title="See the test screen exactly as students will see it (nothing is saved)"
                    >
                      Preview
                    </ButtonLink>
                    {can(user, "tests.update") && <ButtonLink size="sm" variant="outline" href={`/dashboard/tests/${id}/edit`} leftIcon={<Pencil className="h-3.5 w-3.5" />}>Edit</ButtonLink>}
                    {can(user, "tests.update") && <Button size="sm" variant={test.status === "published" ? "outline" : "accent"} loading={busy} onClick={() => void togglePublish()}>{test.status === "published" ? "Unpublish" : "Publish Now"}</Button>}
                    {can(user, "tests.delete") && test.status !== "published" && test.attemptsCount === 0 && (
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void handleDelete()} className="text-danger-600 hover:bg-danger-50" aria-label="Delete test">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                }
              />

              {/* Everything about the test itself (the list page shows only an overview). */}
              <Card className="p-3 sm:p-5">
                <h2 className="font-display text-[15px] font-semibold text-navy-900">Test details</h2>
                {test.description && <p className="mt-1 text-sm text-navy-500">{test.description}</p>}
                <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      ["Course", test.courseName],
                      ["Subjects", test.subjects.length ? test.subjects.join(", ") : "All subjects"],
                      ["Questions", `${test.totalQuestions} questions`],
                      ["Marking", `${test.maxMarks} marks · +${test.marksPerQuestion} per question · ${Number(test.negativeMarks) > 0 ? `−${test.negativeMarks} per wrong answer` : "no negative marking"}`],
                      ["Duration", `${test.durationMinutes} min`],
                      ["Attempts allowed", test.maxAttempts ? String(test.maxAttempts) : "Unlimited"],
                      ["Available", test.availableFrom || test.availableUntil ? `${test.availableFrom ? formatDate(test.availableFrom) : "Now"} → ${test.availableUntil ? formatDate(test.availableUntil) : "No end"}` : "Always"],
                      ["Published", test.publishedAt ? formatDate(test.publishedAt) : "Not yet"],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">{k}</dt>
                      <dd className="mt-0.5 text-navy-800">{v}</dd>
                    </div>
                  ))}
                </dl>
                {test.accessType === "paid" && (
                  <div className="mt-4 border-t border-navy-100 pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Plans with this test</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {test.plans.length ? (
                        test.plans.map((p) => (
                          <span key={p.id} className="rounded-lg border border-navy-100 bg-surface px-2.5 py-1 text-xs font-medium text-navy-700">
                            {p.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-navy-400">No plan linked yet</span>
                      )}
                    </div>
                  </div>
                )}
              </Card>

              {/* Participation & Completion Statistics */}
              <StatStrip className="grid-cols-2 lg:grid-cols-4">
                <StatStripItem
                  label="Student Participation"
                  value={`${stats.uniqueStudents} students`}
                  sub={`${stats.submittedCount} submitted · ${stats.inProgressCount} in progress`}
                />
                <StatStripItem
                  label="Average Score"
                  value={`${stats.avgScore} / ${stats.maxScore}`}
                  valueClassName="text-royal-700"
                  sub={`${stats.avgPercent}% average score`}
                />
                <StatStripItem
                  label="Average Accuracy"
                  value={`${stats.avgAccuracy}%`}
                  valueClassName="text-success-600"
                  sub="Valid submitted attempts only"
                />
                <StatStripItem
                  label="Score Range"
                  value={
                    <>
                      {stats.highestScore} <span className="text-sm font-normal text-navy-400">high</span> · {stats.lowestScore}{" "}
                      <span className="text-sm font-normal text-navy-400">low</span>
                    </>
                  }
                  sub={`Attempt limit: ${test.maxAttempts ?? "Unlimited"}`}
                />
              </StatStrip>

              <Card className="overflow-hidden">
                <div className="flex flex-wrap gap-1 border-b border-navy-100 bg-surface/60 px-4 pt-3">
                  {(
                    [
                      ["participation", `Participation (${participation.length})`, Users],
                      ["rankings", `Test Rankings (${leaderboard.participants})`, Trophy],
                      ["questions", `Question Paper (${questions.length})`, FileText],
                    ] as const
                  ).map(([k, label, Icon]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTab(k)}
                      className={cn(
                        "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition",
                        tab === k ? "border-royal-600 text-royal-700" : "border-transparent text-navy-500 hover:text-navy-900",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </button>
                  ))}
                </div>

                {tab === "participation" && (
                  <div className="stack-table overflow-x-auto">
                    {participation.length === 0 ? (
                      <EmptyState
                        icon={<Users className="h-5 w-5" />}
                        title="No student attempts yet"
                        description="Once students start this test, their progress and submitted results appear here."
                        className="m-4"
                      />
                    ) : (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-navy-100 bg-surface text-left text-[11px] uppercase tracking-wider text-navy-500">
                            <th className="px-4 py-3 font-semibold">Student</th>
                            <th className="px-4 py-3 font-semibold">Access</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                            <th className="px-4 py-3 text-right font-semibold">Score</th>
                            <th className="px-4 py-3 text-right font-semibold">Accuracy</th>
                            <th className="px-4 py-3 text-right font-semibold">Time</th>
                            <th className="px-4 py-3 font-semibold">Submitted</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-navy-100">
                          {participation.map((p) => {
                            const open = resultsHref(p.studentId);
                            return (
                            <tr
                              key={p.attemptId}
                              onClick={open ? () => router.push(open) : undefined}
                              title={open ? `Open ${p.studentName}'s results` : undefined}
                              className={cn("group hover:bg-surface/60", open && "cursor-pointer")}
                            >
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {open ? (
                                    <Link href={open} onClick={(e) => e.stopPropagation()} className="font-semibold text-navy-900 group-hover:text-royal-700 group-hover:underline">
                                      {p.studentName}
                                    </Link>
                                  ) : (
                                    <p className="font-semibold text-navy-900">{p.studentName}</p>
                                  )}
                                  <StudentIdBadge id={p.studentCode} />
                                </div>
                                <p className="text-xs text-navy-500">{p.studentEmail}</p>
                              </td>
                              <td className="px-4 py-3 text-xs font-medium text-navy-600">{p.accessUsed}</td>
                              <td className="px-4 py-3">
                                <Badge tone={p.status === "in_progress" ? "warning" : "success"}>
                                  {p.status === "in_progress" ? "In Progress" : p.status === "auto_submitted" ? "Auto-Submitted" : "Submitted"}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums text-navy-900">
                                {p.score !== null ? `${p.score} / ${p.maxScore}` : "—"}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums text-navy-700">{p.accuracy !== null ? `${p.accuracy}%` : "—"}</td>
                              <td className="px-4 py-3 text-right tabular-nums text-navy-600">
                                {p.timeTakenSeconds !== null ? formatDuration(p.timeTakenSeconds) : "—"}
                              </td>
                              <td className="px-4 py-3 text-xs text-navy-500">{p.submittedAt ? formatDate(p.submittedAt) : "Running"}</td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {tab === "rankings" && (
                  <div className="stack-table overflow-x-auto">
                    {leaderboard.rows.length === 0 ? (
                      <EmptyState
                        icon={<Trophy className="h-5 w-5" />}
                        title="No ranked submissions yet"
                        description="Rankings include only valid submitted attempts for this exact test (free & paid students together)."
                        className="m-4"
                      />
                    ) : (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-navy-100 bg-surface text-left text-[11px] uppercase tracking-wider text-navy-500">
                            <th data-stack="pair" className="px-4 py-3 font-semibold">Rank</th>
                            <th data-stack="title" className="px-4 py-3 font-semibold">Student</th>
                            <th className="px-4 py-3 font-semibold">Access</th>
                            <th className="px-4 py-3 text-right font-semibold">Score</th>
                            <th className="px-4 py-3 text-right font-semibold">%</th>
                            <th className="px-4 py-3 text-right font-semibold">Accuracy</th>
                            <th className="px-4 py-3 text-right font-semibold">Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-navy-100">
                          {leaderboard.rows.map((r) => {
                            const stuId = studentOfAttempt.get(r.attemptId);
                            const open = resultsHref(stuId);
                            return (
                            <tr
                              key={`${r.rank}-${r.attemptId}`}
                              onClick={open ? () => router.push(open) : undefined}
                              title={open ? `Open ${r.name}'s results` : undefined}
                              className={cn("group hover:bg-surface/60", open && "cursor-pointer")}
                            >
                              <td className="px-4 py-3 font-display font-bold text-navy-900">#{r.rank}</td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {open ? (
                                    <Link href={open} onClick={(e) => e.stopPropagation()} className="font-semibold text-navy-900 group-hover:text-royal-700 group-hover:underline">
                                      {r.name}
                                    </Link>
                                  ) : (
                                    <p className="font-semibold text-navy-900">{r.name}</p>
                                  )}
                                  <StudentIdBadge id={r.userCode} />
                                </div>
                                {r.city && <p className="text-xs text-navy-400">{r.city}</p>}
                              </td>
                              <td className="px-4 py-3">
                                <Badge tone={r.accessUsed === "plan" ? "accent" : "success"}>
                                  {r.accessUsed === "plan" ? "Paid Plan" : "Free"}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums text-navy-900">
                                {r.score} / {r.maxScore}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums text-royal-700 font-semibold">{r.percentage}%</td>
                              <td className="px-4 py-3 text-right tabular-nums text-navy-700">{r.accuracy}%</td>
                              <td className="px-4 py-3 text-right tabular-nums text-navy-600">{formatDuration(r.timeTakenSeconds)}</td>
                            </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {tab === "questions" && (
                  <div className="divide-y divide-navy-100 p-4">
                    {questions.map((q) => (
                      <div key={q.id} className="py-4 first:pt-1 last:pb-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
                          <span className="rounded bg-navy-900 px-2 py-0.5 font-bold text-white">Q{q.position}</span>
                          <span>{q.subject}</span>
                          <span>·</span>
                          <span>{q.topic}</span>
                          <DifficultyBadge difficulty={q.difficulty} />
                          <span className="ml-auto font-semibold text-navy-700">+{q.marks} marks</span>
                        </div>
                        {/* Rich text and pictures, all pictures one small size (a click opens them big). */}
                        <QuestionContent compact html={q.textHtml} text={q.text} className="mt-2 font-medium text-navy-900" />
                        <QuestionImage compact src={q.imageUrl} className="mt-2" />
                        {q.multiple && <p className="mt-2 text-xs font-semibold text-primary-800">More than one option is correct.</p>}
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {q.options.map((o) => (
                            <div
                              key={o.label}
                              className={cn(
                                "flex items-start gap-2 rounded-lg border px-3 py-1.5 text-xs",
                                o.isCorrect ? "border-success-300 bg-success-50 font-semibold text-success-900" : "border-navy-100 bg-white text-navy-700",
                              )}
                            >
                              <span className="pt-px font-bold">{o.label}.</span>
                              <span className="min-w-0 flex-1">
                                {(o.html || o.text) && <QuestionContent compact as="span" html={o.html} text={o.text} />}
                                <OptionImage compact src={o.imageUrl} label={o.label} />
                              </span>
                              {o.isCorrect && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-600" />}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          );
        })()
      )}

    </RequirePermission>
  );
}
