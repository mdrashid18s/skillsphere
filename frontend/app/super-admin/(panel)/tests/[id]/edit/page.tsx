"use client";

import { useAsync } from "@/hooks/useAsync";
import { managedTestService } from "@/services/managedTest.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { ManagedTestForm } from "@/components/admin/ManagedTestForm";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useRouteParams } from "@/hooks/useRouteParams";

/** Manage Tests → a test → Edit, as its own page. */
export default function EditManagedTestPage() {
  const { id } = useRouteParams<{ id: string }>();
  const meta = useAsync(() => managedTestService.meta(), []);
  const detail = useAsync(() => managedTestService.get(id), [id]);
  const error = meta.error ?? detail.error;
  return (
    <RequirePermission perm="tests.update">
      {meta.data && detail.data ? (
        <ManagedTestForm meta={meta.data} editing={detail.data} />
      ) : error ? (
        <ErrorState
          message={error.message}
          onRetry={() => {
            meta.reload();
            detail.reload();
          }}
        />
      ) : (
        <CardSkeleton label="Loading test…" lines={12} />
      )}
    </RequirePermission>
  );
}
