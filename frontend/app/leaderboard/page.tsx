"use client";

import { PageHeader } from "@/components/dashboard/StudentShell";
import { OverallRanking } from "@/components/leaderboard/OverallRanking";

/**
 * Rank among students of the course chosen in My Profile (in their badge group). Until the Easy
 * practice test of every subject is done the student sees what is left; then their rank and the list.
 */
export default function LeaderboardPage() {
  return (
    <>
      <PageHeader title="Leaderboard" description="Your rank among students of your course with the same badge as you." />
      <OverallRanking />
    </>
  );
}
