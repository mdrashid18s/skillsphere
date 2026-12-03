import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminAreaProvider } from "@/contexts/SiteContext";
import { NOINDEX_ROBOTS } from "@/utils/seo";

export const metadata: Metadata = {
  title: { default: "Super admin", template: "%s · Super admin · SkillSphere" },
  robots: NOINDEX_ROBOTS,
};

/** /super-admin/… — links stay inside the admin panel. The session is shared with the rest of the site. */
export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  return <AdminAreaProvider>{children}</AdminAreaProvider>;
}
