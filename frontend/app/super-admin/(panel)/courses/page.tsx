"use client";

import { RequirePermission } from "@/components/admin/AdminShell";
import { CoursesCard } from "@/components/admin/CoursesCard";
import { PageHeader } from "@/components/dashboard/StudentShell";

/** Admin → Courses: every class and exam with its number of students; a course opens its student list. */
export default function AdminCoursesPage() {
  return (
    <RequirePermission perm="courses">
      <PageHeader title="All Courses" description="Every class and exam with its students." />
      <CoursesCard />
    </RequirePermission>
  );
}
