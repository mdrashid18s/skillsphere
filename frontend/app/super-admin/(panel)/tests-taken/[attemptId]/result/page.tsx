"use client";

import { useEffect } from "react";

import { useRouter } from "@/hooks/useNavRouter";
import { testResultHref } from "@/utils/testResultPath";
import { useRouteParams } from "@/hooks/useRouteParams";

/** A test's result moved to Test Management → Test results; old links and bookmarks land there. */
export default function RedirectToTestResultPage() {
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(testResultHref(attemptId, new URLSearchParams(window.location.search).get("student")));
  }, [attemptId, router]);
  return null;
}