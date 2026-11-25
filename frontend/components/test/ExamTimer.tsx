"use client";

import { Clock } from "lucide-react";
import { formatClock } from "@/utils/format";
import { cn } from "@/utils/cn";

export function ExamTimer({ remaining }: { remaining: number }) {
  const critical = remaining <= 60;
  const low = remaining <= 300;
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-xl px-3 py-1.5 font-mono text-[15px] font-semibold tabular-nums transition-colors sm:px-3.5 sm:py-2",
        critical ? "animate-pulse bg-danger-600 text-white" : low ? "bg-warning-50 text-warning-700 ring-1 ring-warning-500/30" : "bg-navy-900 text-white",
      )}
      role="timer"
      aria-live={low ? "polite" : "off"}
      aria-label={`Time remaining ${formatClock(remaining)}`}
    >
      <Clock className="h-4 w-4" aria-hidden />
      {formatClock(remaining)}
    </div>
  );
}
