import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";

export const metadata: Metadata = { title: "My plan" };

export default function SubscriptionLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
