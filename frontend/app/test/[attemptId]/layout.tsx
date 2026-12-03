import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Mock test", robots: NOINDEX_ROBOTS };

export default function AttemptLayout({ children }: { children: React.ReactNode }) {
  return children;
}
