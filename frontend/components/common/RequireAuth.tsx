"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import type { UserRole } from "@/types/auth";
import { FullPageLoader } from "./Feedback";
import { openArea } from "@/utils/area";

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
    else if (status === "authenticated" && !allowed) {
      const to = fallback ?? href("/dashboard");
      // /dashboard serves different screens per role (middleware.ts): load it afresh so the right ones come.
      if (to === "/dashboard" || to.startsWith("/dashboard/")) openArea(to);
      else router.replace(to);
    }
  }, [status, allowed, router, pathname, signinPath, href, fallback]);

  if (status !== "authenticated" || !allowed) return <FullPageLoader label="Checking your session…" />;
  return <>{children}</>;
}
