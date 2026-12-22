"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";

/**
 * useParams() that also works in the static build for shared hosting (deploy/make-build.ps1).
 *
 * There every page with an id in its address is built once, with "_" as the id, and the server's
 * .htaccess answers /results/8f3a…/ with /results/_/. useParams() then says "_", so the real value is
 * read from the address instead, using the list below. With the normal Node server nothing changes.
 *
 * Add a line here when a new [param] folder is added (and a layout with routeStaticParams, see
 * utils/staticParams.ts). Admin pages are listed by their visible address (/dashboard/…).
 */
const PATTERNS = [
  // Student portal
  "/announcements/:id",
  "/dashboard/performance/subjects/:subjectId/topics/:topicId",
  "/dashboard/performance/subjects/:subjectId",
  "/receipt/:id",
  "/results/:attemptId",
  "/test/:attemptId",
  // Admin panel (app/super-admin, shown at /dashboard/…)
  "/dashboard/announcements/:id",
  "/dashboard/courses/:category/:courseId",
  "/dashboard/emails/:id",
  "/dashboard/questions/:id",
  "/dashboard/results/students/:userId",
  "/dashboard/revenue/payments/:id",
  "/dashboard/review/:id",
  "/dashboard/students/:studentId",
  "/dashboard/team/:id",
  "/dashboard/test-logs/:attemptId",
  "/dashboard/test-results/:attemptId",
  "/dashboard/tests-taken/students/:userId",
  "/dashboard/tests-taken/:attemptId",
  "/dashboard/tests/:id",
  "/dashboard/test-preview/:id",
].map((p) => p.split("/").filter(Boolean));

/** The value the static build uses for every [param]. */
export const STATIC_PARAM = "_";

export function hasStaticParam(params: Record<string, string | string[] | undefined> | null | undefined): boolean {
  return !!params && Object.values(params).some((v) => v === STATIC_PARAM);
}

export function resolveRouteParams<T extends Record<string, string>>(params: T, pathname: string): T {
  if (!hasStaticParam(params)) return params;
  const keys = Object.keys(params).sort().join(",");
  const parts = pathname.split("/").filter(Boolean);
  for (const pattern of PATTERNS) {
    const names = pattern.filter((s) => s.startsWith(":")).map((s) => s.slice(1));
    if (names.slice().sort().join(",") !== keys || parts.length < pattern.length) continue;
    const found: Record<string, string> = {};
    const ok = pattern.every((seg, i) => {
      if (seg.startsWith(":")) {
        found[seg.slice(1)] = decodeURIComponent(parts[i]!);
        return true;
      }
      return seg === parts[i];
    });
    if (ok) return { ...params, ...found } as T;
  }
  return params;
}

export function useRouteParams<T extends Record<string, string>>(): T {
  const params = useParams<T>();
  const pathname = usePathname();
  return useMemo(() => resolveRouteParams(params, pathname ?? ""), [params, pathname]);
}
