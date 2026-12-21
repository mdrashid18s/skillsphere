"use client";

import { useMemo } from "react";
import Link from "next/link";

import { useRouter } from "@/hooks/useNavRouter";
import { ArrowLeft, ChevronRight, GraduationCap, Target, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { formatRelative, formatStudentId } from "@/utils/format";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Avatar } from "@/components/common/Avatar";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useSite } from "@/contexts/SiteContext";
import { scoreColor } from "@/utils/scoreColor";
import { useRouteParams } from "@/hooks/useRouteParams";

/** Admin → Dashboard → a course: the students studying it; a student opens their detail page. */
export default function AdminCoursePage() {
  const { category, courseId } = useRouteParams<{ category: string; courseId: string }>();
  const { href } = useSite();
  const router = useRouter();
  const { data, loading, error, reload } = useAsync(() => adminService.courses(), []);
  const [q] = usePageSearch("Search name, ID, email or mobile");

  const course = data?.find((c) => c.category === category && c.id === courseId) ?? null;
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    // Students who took the most tests first.
    return (course?.students ?? [])
      .filter((s) => !t || s.name.toLowerCase().includes(t) || s.email.toLowerCase().includes(t) || (s.mobile ?? "").includes(t) || formatStudentId(s.code).toLowerCase().includes(t))
      .sort((a, b) => b.testsTaken - a.testsTaken);
  }, [course, q]);
  const n = course?.students.length ?? 0;
  const tookTests = course?.students.filter((s) => s.testsTaken > 0).length ?? 0;
  const studentPath = (id: string) => href(`/students/${id}`);

  return (
    <RequirePermission perm="courses">
      <Link href={href("/courses")} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      {loading && !data ? (
        <CardSkeleton label="Loading course…" lines={6} />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : !course ? (
        <EmptyState icon={<Users className="h-5 w-5" />} title="Course not found" description="It may have been removed. Go back to the dashboard and choose a course." />
      ) : (
        <>
          <PageHeader
            title={course.name}
            description={`${n} ${n === 1 ? "student" : "students"} ${course.category === "none" ? "who haven't chosen a class or exam yet" : `in ${course.category === "class" ? "this class" : "this exam"}`}, ${tookTests} took tests.`}
            action={
              <span className="inline-flex items-center gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2 text-sm font-semibold text-navy-700 shadow-card">
                {course.category === "entrance" ? <Target className="h-4 w-4 text-royal-600" /> : <GraduationCap className="h-4 w-4 text-royal-600" />}
                {course.category === "class" ? "Class" : course.category === "entrance" ? "Entrance exam" : "No course"}
              </span>
            }
          />
          <Card>
            <DataTable
              dense
              rows={rows}
              rowKey={(r) => r.id}
              onRowClick={(r) => router.push(studentPath(r.id))}
              empty={<EmptyState icon={<Users className="h-5 w-5" />} title={n ? "No students match" : "No students in this course yet"} description={n ? "Try a different search." : "Students appear here once they choose this course."} />}
              columns={[
                {
                  key: "name",
                  header: "Student",
                  cell: (r) => (
                    <Link href={studentPath(r.id)} onClick={(e) => e.stopPropagation()} className="group flex items-center gap-2.5" title="Open the student's page">
                      <Avatar name={r.name} size="sm" />
                      <span className="min-w-0 max-w-[260px] leading-tight">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-medium capitalize text-navy-900 group-hover:text-royal-700 group-hover:underline">{r.name}</span>
                          <StudentIdBadge id={r.code} />
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-navy-500">{r.email}</span>
                      </span>
                    </Link>
                  ),
                },
                { key: "mobile", header: "Mobile", className: "px-3", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.mobile ? `+91 ${r.mobile}` : <span className="text-navy-400">—</span>}</span> },
                { key: "tests", header: "Tests", align: "right", className: "px-3", cell: (r) => <span className="font-semibold tabular-nums text-navy-900">{r.testsTaken}</span> },
                {
                  key: "marks",
                  header: "Avg marks",
                  align: "right",
                  className: "px-3",
                  cell: (r) =>
                    r.overallPercent == null ? (
                      <span className="text-navy-400">—</span>
                    ) : (
                      <span className="font-semibold tabular-nums" style={{ color: scoreColor(r.overallPercent, 100) }}>
                        {r.overallPercent.toFixed(1)}%
                      </span>
                    ),
                },
                { key: "active", header: "Last active", className: "px-3", cell: (r) => <span className="whitespace-nowrap text-navy-500">{formatRelative(r.lastActiveAt)}</span> },
                { key: "status", header: "Status", className: "px-3", cell: (r) => <Badge tone={r.status === "active" ? "primary" : "danger"}>{r.status === "active" ? "Active" : "Inactive"}</Badge> },
                { key: "open", header: "", align: "right", cell: () => <ChevronRight className="ml-auto h-4 w-4 text-navy-300" /> },
              ]}
            />
          </Card>
        </>
      )}
    </RequirePermission>
  );
}
