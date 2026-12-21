"use client";

import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { QuestionEditor } from "@/components/admin/QuestionEditor";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";

/** Question bank → Add question: the full-page editor with a blank question. */
export default function NewQuestionPage() {
  const catalog = useAsync(() => adminService.catalog(), []);
  return (
    <RequirePermission perm="questions.add">
      {catalog.data ? (
        <QuestionEditor catalog={catalog.data} />
      ) : catalog.error ? (
        <ErrorState message={catalog.error.message} onRetry={catalog.reload} />
      ) : (
        <CardSkeleton label="Loading form…" lines={10} />
      )}
    </RequirePermission>
  );
}
