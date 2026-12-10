"use client";

import { Award } from "lucide-react";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { CardSkeleton, EmptyState } from "@/components/common/Feedback";
import { BadgeCollection, useMyBadge } from "@/components/badges/Badges";

/** /badges — the student's points and badges: current badge, next goal, every badge, points rules and history. */
export default function BadgesPage() {
  const { data, loading, reload } = useMyBadge();

  return (
    <>
      <PageHeader title="My badges" description="Earn points in every test and unlock badges from Bronze to Grand Master." />
      {loading ? (
        <CardSkeleton lines={8} />
      ) : !data ? (
        <EmptyState
          icon={<Award className="h-5 w-5" />}
          title="Badges aren’t available right now"
          description="Please try again in a moment."
          action={
            <button type="button" onClick={reload} className="text-sm font-semibold text-royal-700 hover:underline">
              Try again
            </button>
          }
        />
      ) : (
        <BadgeCollection data={data} />
      )}
    </>
  );
}
