"use client";

import { Suspense } from "react";
import { RequirePermission } from "@/components/admin/AdminShell";
import { EmailsView } from "@/components/admin/EmailsView";
import { CardSkeleton } from "@/components/common/Feedback";

/** Settings → Email Templates: every email the website sends, and the template each one is sent with. */
export default function AdminEmailsPage() {
  return (
    <RequirePermission perm="emails">
      <Suspense fallback={<CardSkeleton label="Loading email templates…" lines={8} />}>
        <EmailsView />
      </Suspense>
    </RequirePermission>
  );
}