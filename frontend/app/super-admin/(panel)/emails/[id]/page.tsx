"use client";

import { useRouteParams } from "@/hooks/useRouteParams";
import { RequirePermission } from "@/components/admin/AdminShell";
import { EmailEditor } from "@/components/admin/EmailEditor";

/** Settings → Email Templates → change one template. */
export default function EditEmailTemplatePage() {
  const { id } = useRouteParams<{ id: string }>();
  return (
    <RequirePermission perm="emails.update">
      <EmailEditor key={id} id={id} />
    </RequirePermission>
  );
}