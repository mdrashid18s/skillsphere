"use client";

import { FileQuestion } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { QuestionEditor } from "@/components/admin/QuestionEditor";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useRouteParams } from "@/hooks/useRouteParams";

/** Question bank → Edit question: the full-page editor with the saved question. */
export default function EditQuestionPage() {
  const { id } = useRouteParams<{ id: string }>();
  const { href } = useSite();
  const data = useAsync(async () => {
    const [catalog, question] = await Promise.all([adminService.catalog(), adminService.question(id)]);
    return { catalog, question };
  }, [id]);

  return (
    <RequirePermission perm="questions.update">
      {data.data?.question ? (
        <QuestionEditor key={data.data.question.id} catalog={data.data.catalog} initial={data.data.question} />
      ) : data.data ? (
        <EmptyState
          icon={<FileQuestion className="h-5 w-5" />}
          title="Question not found"
          description="It may have been deleted."
          action={<ButtonLink href={href("/questions/all")}>Back to Question Bank</ButtonLink>}
        />
      ) : data.error ? (
        <ErrorState message={data.error.message} onRetry={data.reload} />
      ) : (
        <CardSkeleton label="Loading question…" lines={10} />
      )}
    </RequirePermission>
  );
}
