"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { track } from "@/utils/tracker";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { useToast } from "@/contexts/ToastContext";
import { practiceService, type ReportReason } from "@/services/extras.service";
import { cn } from "@/utils/cn";

const REASON_LABEL: Record<ReportReason, string> = {
  wrong_answer: "The correct answer shown is wrong",
  wrong_options: "None of the options is correct, or two options are the same",
  unclear: "The question or options are hard to understand",
  typo: "Spelling or typing mistake",
  image: "A picture or formula is missing or not showing properly",
  other: "Something else",
};

const TEXT = {
  exam: {
    description: "What's wrong with it? Your timer keeps running and your answer stays as it is.",
    placeholder: "Tell us more (optional), e.g. options B and C are the same",
    thanks: "Our team will check it. Carry on with your test.",
  },
  review: {
    description: "What's wrong with it? Our team checks every report.",
    placeholder: "Tell us more (optional), e.g. which option should be correct",
    thanks: "Our team will check it and let you know once it's fixed.",
  },
};

/** During the test the answer isn't shown, so "the marked answer is wrong" is offered only afterwards. */
const REASONS: Record<"exam" | "review", ReportReason[]> = {
  exam: ["wrong_options", "unclear", "typo", "image", "other"],
  review: ["wrong_answer", "wrong_options", "unclear", "typo", "image", "other"],
};

/**
 * Report a wrong / unclear question to the super admin (Question Management → Reported Questions).
 * A red warning icon; once sent it stays marked "Reported". Used on the test screen and on the answer review.
 */
export function ReportQuestionButton({
  questionId,
  reported = false,
  context,
  onReported,
  className,
}: {
  questionId: string;
  reported?: boolean;
  context: "exam" | "review";
  onReported?: (questionId: string) => void;
  className?: string;
}) {
  const toast = useToast();
  const reasons = REASONS[context];
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [reason, setReason] = useState<ReportReason>(reasons[0]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const done = reported || sent;

  const send = async () => {
    setBusy(true);
    try {
      await practiceService.report(questionId, reason, message.trim() || undefined);
      track({ category: "question", action: "report", label: reason, data: { questionId, context } });
      setSent(true);
      setOpen(false);
      setMessage("");
      onReported?.(questionId);
      toast.success("Thanks! Question reported", TEXT[context].thanks);
    } catch (e) {
      toast.error("Couldn't send your report", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={done ? "You reported this question. Click to change your report." : "Something wrong with this question? Report it."}
        aria-label={done ? "Question reported" : "Report this question"}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition print:hidden",
          done ? "border-danger-600 bg-danger-600 text-white hover:bg-danger-700" : "border-danger-200 bg-danger-50 text-danger-700 hover:border-danger-300 hover:bg-danger-100",
          className,
        )}
      >
        <TriangleAlert className="h-3.5 w-3.5" /> {done ? "Reported" : "Report"}
      </button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="Report this question"
        description={TEXT[context].description}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void send()} loading={busy} leftIcon={<TriangleAlert className="h-4 w-4" />}>
              Send report
            </Button>
          </>
        }
      >
        <div className="space-y-2" role="radiogroup" aria-label="What's wrong with the question?">
          {reasons.map((k) => (
            <label key={k} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm", reason === k ? "border-danger-400 bg-danger-50/60" : "border-navy-100 hover:bg-surface")}>
              <input type="radio" name={`reason-${questionId}`} checked={reason === k} onChange={() => setReason(k)} className="h-4 w-4 accent-danger-600" />
              {REASON_LABEL[k]}
            </label>
          ))}
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, 500))}
          rows={3}
          placeholder={TEXT[context].placeholder}
          className="mt-3 w-full rounded-xl border border-navy-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-400"
        />
      </Modal>
    </>
  );
}
