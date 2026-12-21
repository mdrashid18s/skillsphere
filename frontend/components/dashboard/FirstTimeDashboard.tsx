"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Flame, Lock, PlayCircle, Trophy } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";
import { AceSpotlightBanner, SHOW_ACE_BANNER } from "./AceSpotlightBanner";
import { Greeting } from "./Greeting";
import { StatTile } from "./StatTile";
import { StudentCoursesSection } from "./StudentCoursesSection";
import { TestsOverview } from "@/components/test/TestsOverview";
import { BadgeProgress, useMyBadge } from "@/components/badges/Badges";
import { ButtonLink } from "@/components/common/Button";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ProgressBar } from "@/components/common/ProgressBar";
import { profileCourseName, useSection } from "@/utils/section";

/** Reusable locked analytics preview overlay: shows faded structure behind a crisp Lock badge. */
function LockedCard({
  title,
  subtitle,
  lockTitle,
  startHref,
  preview,
}: {
  title: string;
  subtitle?: string;
  lockTitle: string;
  startHref: string;
  preview: ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} subtitle={subtitle} />
      <CardBody>
        <div className="relative overflow-hidden rounded-xl border border-navy-100 bg-surface/60 p-4">
          <div className="pointer-events-none select-none opacity-35 blur-[1.5px]" aria-hidden>
            {preview}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/60 px-4 text-center backdrop-blur-[1px]">
            <span className="grid h-10 w-10 place-items-center rounded-full border border-navy-200 bg-white text-royal-600 shadow-sm">
              <Lock className="h-4 w-4" />
            </span>
            <p className="text-sm font-semibold text-navy-900">{lockTitle}</p>
            <Link
              href={startHref}
              className="text-xs font-semibold text-royal-700 hover:text-royal-900 hover:underline"
            >
              Take your first test →
            </Link>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

/**
 * Shown until the student completes their first test: renders the exact same dashboard layout
 * (KPIs, Score over time graph, Topic mastery, Subject performance, Recent test & Enrolled course + Package card)
 * with clean Lock overlays instead of empty screens.
 */
export function FirstTimeDashboard({ name }: { name: string }) {
  const { href } = useSite();
  const { user, profile } = useAuth();
  const facts = useCatalogFacts();
  const startHref = href("/test/start");
  // On the Classes / Entrance site, that site's course.
  const activeCourseName = profileCourseName(profile, useSection());
  // A new account starts at Bronze 1 (0 points) and sees how many points lead to Bronze 2.
  const myBadge = useMyBadge().data;

  return (
    <div className="space-y-4">
      <Greeting
        name={name}
        studentId={user?.role === "student" ? user.code : null}
        badge={myBadge && <BadgeProgress data={myBadge} />}
        courseName={activeCourseName}
        subtitle={
          activeCourseName
            ? `Your ${activeCourseName} workspace is ready. Take your first ${facts.questions}-question test to unlock your scores and analytics.`
            : "Take your first test to unlock your percentage, rank, subject scores and topic mastery."
        }
        action={
          <>
            <ButtonLink href={startHref} leftIcon={<PlayCircle />}>
              Start first test
            </ButtonLink>
            <ButtonLink href={href("/profile")} variant="outline">
              Complete profile
            </ButtonLink>
          </>
        }
      />

      {/* 4 KPI tiles matching the live dashboard, locked until first submission */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          index={0}
          label="Overall %"
          value={0}
          format={() => "—"}
          icon={<Award />}
          tone="indigo"
          hint="The average of your marks in every test, as a percentage of the maximum marks."
          footer={
            <p className="flex items-center gap-1.5 text-[12px] text-navy-500">
              <Lock className="h-3.5 w-3.5 text-royal-600" /> Unlocks after your first test
            </p>
          }
        />
        <StatTile
          index={1}
          label="Rank"
          value={0}
          format={() => "—"}
          icon={<Trophy />}
          tone="info"
          hint="Your leaderboard rank. It appears after you finish the Easy practice test of every subject."
          href="/leaderboard"
          footer={
            <p className="flex items-center gap-1.5 text-[12px] text-navy-500">
              <Lock className="h-3.5 w-3.5 text-royal-600" /> Appears after your first test
            </p>
          }
        />
        <StatTile
          index={2}
          label="Tests completed"
          value={0}
          icon={<CheckCircle2 />}
          tone="success"
          hint="Total tests you have submitted so far, plus your weekly goal."
          footer={
            <div>
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="text-navy-500">This week</span>
                <span className="font-semibold tabular-nums text-navy-800">0 / 5</span>
              </div>
              <ProgressBar value={0} tone="success" className="mt-1.5" label="Weekly goal progress" />
            </div>
          }
        />
        <StatTile
          index={3}
          label="Current streak"
          value={0}
          format={() => "0 days"}
          icon={<Flame />}
          tone="orange"
          hint="Consecutive days of practice. Submit a test within 30 hours to keep it alive."
          footer={
            <p className="flex items-center gap-1.5 text-[12px] text-navy-500">
              <span className="h-1.5 w-1.5 rounded-full bg-navy-300" aria-hidden />
              Take a test today
            </p>
          }
        />
      </div>

      {/* Score over time graph (locked preview) */}
      <LockedCard
        title={activeCourseName ? `Score over time · ${activeCourseName}` : "Score over time"}
        subtitle="Your score trend"
        lockTitle="Score graph unlocks after your first test"
        startHref={startHref}
        preview={
          <svg viewBox="0 0 600 130" className="h-36 w-full">
            <line x1="20" y1="25" x2="580" y2="25" stroke="#CBD5E1" strokeDasharray="4 4" />
            <line x1="20" y1="65" x2="580" y2="65" stroke="#CBD5E1" strokeDasharray="4 4" />
            <line x1="20" y1="105" x2="580" y2="105" stroke="#CBD5E1" strokeDasharray="4 4" />
            <path
              d="M25,95 C110,82 175,68 250,58 C340,46 420,52 570,22"
              fill="none"
              stroke="#3B5BDB"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {[25, 160, 295, 430, 570].map((cx, idx) => (
              <circle key={cx} cx={cx} cy={[95, 74, 56, 48, 22][idx]} r="5" fill="#1C2541" />
            ))}
          </svg>
        }
      />

      {/* Free & Paid Centralized Tests immediately ready for newly registered students */}
      <TestsOverview />

      {/* Topic mastery (locked preview) */}
      <LockedCard
        title="Topic mastery"
        subtitle="Difficulty weighted"
        lockTitle="Topic mastery unlocks after your first test"
        startHref={startHref}
        preview={
          <div className="space-y-3 py-1">
            {[78, 54, 38].map((w, i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-navy-700">
                  <span>Topic {i + 1}</span>
                  <span>{w}%</span>
                </div>
                <div className="h-2 rounded-full bg-navy-100">
                  <div className="h-full rounded-full bg-royal-500" style={{ width: `${w}%` }} />
                </div>
              </div>
            ))}
          </div>
        }
      />

      {/* Subject performance (locked preview) */}
      <LockedCard
        title="Subject performance"
        subtitle="Subject-wise score"
        lockTitle="Subject performance unlocks after your first test"
        startHref={startHref}
        preview={
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
            {["Subject 1", "Subject 2", "Subject 3"].map((lbl, idx) => (
              <div key={lbl} className="rounded-xl border border-navy-100 bg-white p-3.5">
                <p className="text-xs font-semibold text-navy-700">{lbl}</p>
                <p className="mt-1 font-display text-lg font-bold text-navy-900">{[76, 62, 84][idx]}%</p>
                <div className="mt-2 h-1.5 rounded-full bg-navy-100">
                  <div className="h-full rounded-full bg-royal-500" style={{ width: `${[76, 62, 84][idx]}%` }} />
                </div>
              </div>
            ))}
          </div>
        }
      />

      {/* Recent test result (locked preview) */}
      <LockedCard
        title={activeCourseName ? `Recent test result · ${activeCourseName}` : "Recent test result"}
        lockTitle="Your latest test result will appear here"
        startHref={startHref}
        preview={
          <div className="flex items-center gap-4 py-1">
            <div className="grid h-12 w-12 place-items-center rounded-full border-4 border-navy-200 text-xs font-bold text-navy-600">
              —%
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-44 rounded bg-navy-100" />
              <div className="h-2.5 w-28 rounded bg-navy-100" />
            </div>
          </div>
        }
      />

      {/* Enrolled course card + actual Package Card neatly below */}
      <StudentCoursesSection />

      {/* Large dark spotlight banner at the very bottom of the dashboard */}
      {SHOW_ACE_BANNER && <AceSpotlightBanner courseName={activeCourseName} />}
    </div>
  );
}
