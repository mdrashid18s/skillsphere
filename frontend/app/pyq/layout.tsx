import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";

export const metadata: Metadata = { title: "Previous Year Questions", robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
