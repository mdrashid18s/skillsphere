import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "My plan", robots: NOINDEX_ROBOTS };

export default function SubscriptionLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
