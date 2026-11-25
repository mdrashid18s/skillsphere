"use client";

import { useParams } from "next/navigation";
import { RequireAuth } from "@/components/common/RequireAuth";
import { ExamScreen } from "@/components/test/ExamScreen";

export default function ExamPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  return (
    <RequireAuth>
      <ExamScreen attemptId={attemptId} />
    </RequireAuth>
  );
}
