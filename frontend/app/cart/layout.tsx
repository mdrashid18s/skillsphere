import type { Metadata } from "next";
import { StudentShell } from "@/components/dashboard/StudentShell";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Cart", robots: NOINDEX_ROBOTS };

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return <StudentShell>{children}</StudentShell>;
}
