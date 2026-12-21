"use client";

import { FileQuestion, Lock } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { QuestionEditor } from "@/components/admin/QuestionEditor";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useRouteParams } from "@/hooks/useRouteParams";

/**
 * Review Questions → Edit: the reviewer corrects a question (published or not) in the full editor. A
 * question already used in a test is locked — results refer to it — so it opens read-only here.
 */
export default function ReviewEditQuestionPage() {
  const { id } = useRouteParams<{ id: string }>();
  const { href } = useSite();
  const data = useAsync(async () => {
    const [catalog, question] = await Promise.all([adminService.catalog(), adminService.reviewQuestion(id)]);
    return { catalog, question };
  }, [id]);
  const back = <ButtonLink href={href("/review")}>Back to Review Questions</ButtonLink>;

  return (
    <RequirePermission perm="review.update">
      {data.data?.question.usage?.locked ? (
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="This question can’t be changed"
          description="It has already been used in a test, so it stays as it is — students’ results refer to it."
          action={back}
        />
      ) : data.data ? (
        <QuestionEditor key={data.data.question.id} catalog={data.data.catalog} initial={data.data.question} mode="review" />
      ) : data.error ? (
        data.error.status === 404 ? (
          <EmptyState icon={<FileQuestion className="h-5 w-5" />} title="Question not found" description="It may have been deleted." action={back} />
        ) : (
          <ErrorState message={data.error.message} onRetry={data.reload} />
        )
      ) : (
        <CardSkeleton label="Loading question…" lines={10} />
      )}
    </RequirePermission>
  );
}
