"use client";

import { usePathname as useNextPathname } from "next/navigation";

/**
 * usePathname() without a trailing slash. The static build for shared hosting (trailingSlash: true)
 * shows "/dashboard/tests/", the Node server "/dashboard/tests": every page compares the latter.
 */
export function usePathname(): string {
  const path = useNextPathname() ?? "/";
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}
