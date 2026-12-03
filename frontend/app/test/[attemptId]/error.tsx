"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function ExamAttemptError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Exam screen error:", error);
  }, [error]);

  return (
    <div className="grid min-h-screen place-items-center bg-surface px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-card sm:p-8">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-warning-50 text-warning-700">
          <AlertTriangle className="h-6 w-6" />
        </span>
        <h1 className="mt-4 font-display text-xl font-bold text-navy-900">Test screen interrupted</h1>
        <p className="mt-2 text-sm text-navy-500">
          Your selected answers are saved automatically. Resume your test right away — your remaining timer continues safely.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent-400 px-4 text-sm font-semibold text-white transition hover:opacity-95"
          >
            <RotateCcw className="h-4 w-4" />
            Resume test
          </button>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-xl border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-700 transition hover:bg-navy-50"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
