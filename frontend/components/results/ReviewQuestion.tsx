"use client";

import { track } from "@/utils/tracker";
import { useState } from "react";
import { CheckCircle2, Clock, Flag, Lightbulb, XCircle } from "lucide-react";
import type { ReviewedQuestion } from "@/types/result";
import { DifficultyBadge, Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { OptionImage, QuestionImage, RichText } from "@/components/common/RichText";
import { useToast } from "@/contexts/ToastContext";
import { BookmarkButton } from "@/components/test/BookmarkButton";
import { useQuestionLang } from "@/components/test/QuestionLang";
import { practiceService, type ReportReason } from "@/services/extras.service";
import { formatDuration } from "@/utils/format";
import { cn } from "@/utils/cn";

const REASONS: { k: ReportReason; label: string }[] = [
  { k: "wrong_answer", label: "The marked answer is wrong" },
  { k: "typo", label: "Spelling or typing mistake" },
  { k: "unclear", label: "Question or options are unclear" },
  { k: "other", label: "Something else" },
];

/** Report a wrong / unclear question to the super admin. */
function ReportButton({ questionId, reported }: { questionId: string; reported?: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(!!reported);
  const [reason, setReason] = useState<ReportReason>("wrong_answer");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      await practiceService.report(questionId, reason, message.trim() || undefined);
      track({ category: "question", action: "report", label: reason, data: { questionId } });
      setDone(true);
      setOpen(false);
      toast.success("Thanks for reporting", "Our team will check this question.");
    } catch (e) {
      toast.error("Couldn't send the report", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition print:hidden", done ? "text-warning-700" : "text-navy-400 hover:bg-navy-50 hover:text-navy-800")}
      >
        <Flag className={cn("h-3.5 w-3.5", done && "fill-current")} /> {done ? "Reported" : "Report"}
      </button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Report this question"
        description="Tell us what's wrong. The admin reviews every report."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void send()} loading={busy}>
              Send report
            </Button>
          </>
        }
      >
        <div className="space-y-2" role="radiogroup">
          {REASONS.map((r) => (
            <label key={r.k} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm", reason === r.k ? "border-navy-900 bg-surface" : "border-navy-100")}>
              <input type="radio" name={`reason-${questionId}`} checked={reason === r.k} onChange={() => setReason(r.k)} className="h-4 w-4 text-navy-900" />
              {r.label}
            </label>
          ))}
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 500))}
          rows={3}
          placeholder="Details (optional), e.g. which option should be correct"
          className="mt-3 w-full rounded-xl border border-navy-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400"
        />
      </Modal>
    </>
  );
}

export function ReviewQuestion({ q }: { q: ReviewedQuestion }) {
  const { pick } = useQuestionLang();
  const status = !q.selected ? "skipped" : q.selected === q.correctOption ? "correct" : "wrong";
  return (
    <article className="break-inside-avoid rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:p-6 print:shadow-none" aria-labelledby={`rq-${q.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-display font-semibold text-navy-900">Q{q.number}</span>
        {status === "correct" && <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Correct · +{q.marks}</Badge>}
        {status === "wrong" && <Badge tone="danger" icon={<XCircle className="h-3 w-3" />}>Incorrect · −1</Badge>}
        {status === "skipped" && <Badge>Not attempted</Badge>}
        <DifficultyBadge difficulty={q.difficulty} />
        <span className="text-navy-400">{q.topic}</span>
        <span className="ml-auto inline-flex items-center gap-2">
          {q.timeSpent > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-navy-400">
              <Clock className="h-3 w-3" /> {formatDuration(q.timeSpent)}
            </span>
          )}
          <span className="print:hidden">
            <BookmarkButton questionId={q.id} />
          </span>
          <ReportButton questionId={q.id} reported={q.reported} />
        </span>
      </div>
      <p id={`rq-${q.id}`} className="mt-3 font-medium leading-relaxed text-navy-900">
        <RichText text={pick(q.text, q.textHi)} />
      </p>
      <QuestionImage src={q.imageUrl} />
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {q.options.map((o) => {
          const isCorrect = o.key === q.correctOption;
          const isChosen = o.key === q.selected;
          return (
            <li
              key={o.key}
              className={cn(
                "rounded-xl border px-3.5 py-2.5 text-sm",
                isCorrect ? "border-success-500/40 bg-success-50 text-success-700" : isChosen ? "border-danger-500/40 bg-danger-50 text-danger-700" : "border-navy-100 text-navy-700",
              )}
            >
              <span className="flex items-center gap-3">
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold", isCorrect ? "bg-success-600 text-white" : isChosen ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-500")}>{o.key}</span>
                <RichText text={pick(o.text, o.textHi)} className="min-w-0 flex-1" />
                {isCorrect && <span className="ml-auto text-xs font-semibold">Correct answer</span>}
                {isChosen && !isCorrect && <span className="ml-auto text-xs font-semibold">Your answer</span>}
              </span>
              <OptionImage src={o.imageUrl} label={o.key} />
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex gap-3 rounded-xl bg-primary-50/60 p-4 text-sm text-navy-700">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" />
        <div>
          <span className="font-semibold text-navy-900">Explanation. </span>
          <RichText text={pick(q.explanation, q.explanationHi)} />
        </div>
      </div>
    </article>
  );
}
