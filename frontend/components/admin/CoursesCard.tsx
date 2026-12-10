"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import type { AdminCourse } from "@/types/admin";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ErrorState } from "@/components/common/Feedback";
import { useSite } from "@/contexts/SiteContext";
import { cn } from "@/utils/cn";

/** Admin path of a course's student page. */
export const coursePath = (c: Pick<AdminCourse, "category" | "id">) => `/courses/${c.category}/${c.id}`;

type Track = "class" | "entrance";
const TRACKS: { id: Track; label: string }[] = [
  { id: "class", label: "Schools" },
  { id: "entrance", label: "Entrance" },
];

/** Admin dashboard: classes or exams (toggle) with their number of students; a course opens its student list. */
export function CoursesCard() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => adminService.courses(), []);
  const [track, setTrack] = useState<Track>("class");

  const courses = data ?? [];
  const shown = courses.filter((c) => c.category === track);
  const inTrack = shown.reduce((s, c) => s + c.students.length, 0);
  const noCourse = courses.find((c) => c.category === "none");

  return (
    <Card className="flex h-full flex-col">
      <CardHeader
        title="Courses"
        subtitle={data ? `${inTrack} ${inTrack === 1 ? "student" : "students"} in ${track === "class" ? "school classes" : "entrance exams"}` : "Students in each course"}
        action={
          <div className="inline-flex rounded-xl border border-navy-100 bg-surface p-1" role="tablist" aria-label="Course type">
            {TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={track === t.id}
                onClick={() => setTrack(t.id)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
                  track === t.id ? "bg-white text-navy-900 shadow-card" : "text-navy-500 hover:text-navy-900",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />
      <CardBody className="flex flex-1 flex-col">
        {loading && !data ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="h-11 animate-pulse rounded-xl bg-navy-50" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {shown.map((c) => {
                const n = c.students.length;
                return (
                  <Link
                    key={c.id}
                    href={href(coursePath(c))}
                    title={`${c.name}: ${n} ${n === 1 ? "student" : "students"}`}
                    className={cn(
                      "group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2.5 sm:px-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
                      n ? "border-navy-100 bg-white hover:border-royal-300 hover:bg-royal-50/40" : "border-navy-100/70 bg-surface/60 hover:border-navy-200",
                    )}
                  >
                    <span className={cn("min-w-0 break-words text-sm font-semibold sm:truncate", n ? "text-navy-900" : "text-navy-400")}>{c.name}</span>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums",
                        n ? "bg-royal-50 text-royal-700 group-hover:bg-royal-600 group-hover:text-white" : "bg-navy-50 text-navy-400",
                      )}
                    >
                      <Users className="h-3 w-3 max-[399px]:hidden" />
                      {n}
                    </span>
                  </Link>
                );
              })}
            </div>
            {noCourse && noCourse.students.length > 0 && (
              <Link href={href(coursePath(noCourse))} className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs font-semibold text-navy-500 hover:text-navy-900">
                <span>
                  {noCourse.students.length} {noCourse.students.length === 1 ? "student hasn't" : "students haven't"} chosen a course yet
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
