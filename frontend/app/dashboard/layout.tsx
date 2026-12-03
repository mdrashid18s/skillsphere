import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Dashboard", robots: NOINDEX_ROBOTS };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
