"use client";

import { useState } from "react";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { OverallRanking, type LeaderboardTab } from "@/components/leaderboard/OverallRanking";
import { cn } from "@/utils/cn";

/**
 * Rank among students of the course chosen in My Profile (in their badge group). Until the Easy
 * practice test of every subject is done the student sees what is left; then their rank and the list.
 */
export default function LeaderboardPage() {
  const [boardTab, setBoardTab] = useState<LeaderboardTab>("overall");

  const toggle = (
    <div role="tablist" aria-label="Leaderboard mode" className="inline-flex shrink-0 items-center gap-0.5 rounded-xl bg-navy-100/80 p-1">
      {(
        [
          ["overall", "Badge"],
          ["test", "Same test"],
        ] as const
      ).map(([k, lbl]) => (
        <button
          key={k}
          role="tab"
          aria-selected={boardTab === k}
          type="button"
          onClick={() => setBoardTab(k)}
          className={cn(
            "h-7 rounded-lg px-2.5 text-[12px] font-semibold transition sm:h-8 sm:px-3 sm:text-[13px]",
            boardTab === k ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:bg-white/70 hover:text-navy-900",
          )}
        >
          {lbl}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title="Leaderboard" description="Your badge group" action={toggle} />
      <OverallRanking boardTab={boardTab} />
    </>
  );
}
