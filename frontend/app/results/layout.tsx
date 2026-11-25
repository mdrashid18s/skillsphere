import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";

export const metadata: Metadata = { title: "Results" };

export default function ResultsLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
