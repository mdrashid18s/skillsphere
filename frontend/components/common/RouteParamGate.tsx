"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { hasStaticParam } from "@/hooks/useRouteParams";

/**
 * Static build only (deploy/make-build.ps1): a page with an id in its address was built with "_" as
 * the id. The page waits until it runs in the browser, where useRouteParams() reads the real id from
 * the address, so it never asks the API for "_". With the normal Node server it renders at once.
 */
export function RouteParamGate({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (hasStaticParam(params) && !mounted) return null;
  return <>{children}</>;
}
