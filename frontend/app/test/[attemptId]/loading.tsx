import { FullPageLoader } from "@/components/common/Feedback";

/** Shown at once while the exam screen opens (after Begin test, Resume or Retake), so it never looks stuck. */
export default function ExamLoading() {
  return (
    <div className="grid min-h-screen place-items-center bg-surface">
      <FullPageLoader label="Opening your test…" />
    </div>
  );
}
