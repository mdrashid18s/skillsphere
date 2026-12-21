"use client";

import { RequireAuth } from "@/components/common/RequireAuth";
import { ExamScreen } from "@/components/test/ExamScreen";
import { useRouteParams } from "@/hooks/useRouteParams";

export default function ExamPage() {
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  return (
    <RequireAuth>
      <ExamScreen attemptId={attemptId} />
    </RequireAuth>
  );
}
