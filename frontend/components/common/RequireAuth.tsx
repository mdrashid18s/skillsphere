"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import type { UserRole } from "@/types/auth";
import { FullPageLoader } from "./Feedback";

/**
 * Client-side route guard. This is UX only – every API endpoint is independently
 * protected by Sanctum + role middleware on the backend.
 */
export function RequireAuth({ children, roles, fallback }: { children: ReactNode; roles?: UserRole[]; fallback?: string }) {
  const { status, user } = useAuth();
  const { href, signinPath } = useSite();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = !roles || (user && roles.includes(user.role));

  useEffect(() => {
    if (status === "guest") router.replace(`${signinPath}?next=${encodeURIComponent(pathname)}`);
    else if (status === "authenticated" && !allowed) router.replace(fallback ?? href("/dashboard"));
  }, [status, allowed, router, pathname, signinPath, href, fallback]);

  if (status !== "authenticated" || !allowed) return <FullPageLoader label="Checking your session…" />;
  return <>{children}</>;
}
