import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";

export const metadata: Metadata = { title: "Start a test" };

export default function StartTestLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
