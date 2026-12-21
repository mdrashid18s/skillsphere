"use client";

import { useEffect } from "react";

import { useRouter } from "@/hooks/useNavRouter";
import { useRouteParams } from "@/hooks/useRouteParams";

/** Step-by-step attempt logs now live under Logs → Test Logs. */
export default function RedirectToTestLogPage() {
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/dashboard/test-logs/${attemptId}`);
  }, [attemptId, router]);
  return null;
}
