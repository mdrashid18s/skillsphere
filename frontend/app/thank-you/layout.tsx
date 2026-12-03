import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Thank you", robots: NOINDEX_ROBOTS };

export default function ThankYouLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
