"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RequirePermission } from "@/components/admin/AdminShell";
import { EmailEditor } from "@/components/admin/EmailEditor";
import { CardSkeleton } from "@/components/common/Feedback";

/** A new template for the email in ?email=<key>. */
function NewTemplate() {
  const email = useSearchParams().get("email") ?? undefined;
  return <EmailEditor key={email} emailKey={email} />;
}

export default function NewEmailTemplatePage() {
  return (
    <RequirePermission perm="emails.add">
      <Suspense fallback={<CardSkeleton label="Loading email templates…" lines={10} />}>
        <NewTemplate />
      </Suspense>
    </RequirePermission>
  );
}