import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

export default function SuperAdminPanelLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
