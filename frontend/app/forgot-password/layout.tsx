import type { Metadata } from "next";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = { title: "Reset password", robots: NOINDEX_ROBOTS };

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
