"use client";

import { useAsync } from "@/hooks/useAsync";
import { managedTestService } from "@/services/managedTest.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { ManagedTestForm } from "@/components/admin/ManagedTestForm";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";

/** Manage Tests → Create New Test, as its own page. */
export default function CreateManagedTestPage() {
  const meta = useAsync(() => managedTestService.meta(), []);
  return (
    <RequirePermission perm="tests.add">
      {meta.data ? <ManagedTestForm meta={meta.data} /> : meta.error ? <ErrorState message={meta.error.message} onRetry={meta.reload} /> : <CardSkeleton label="Loading form…" lines={12} />}
    </RequirePermission>
  );
}
