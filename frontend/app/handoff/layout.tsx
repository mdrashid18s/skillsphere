import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Signing you in", robots: NOINDEX_ROBOTS };

export default function HandoffLayout({ children }: { children: React.ReactNode }) {
  return children;
}
