import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Get started", robots: NOINDEX_ROBOTS };

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
