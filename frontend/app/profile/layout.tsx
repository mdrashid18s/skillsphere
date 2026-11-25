import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";

export const metadata: Metadata = { title: "My Profile" };

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
