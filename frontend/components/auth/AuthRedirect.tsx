"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authRedirectUrl, type AuthView } from "@/utils/authRedirect";

/** Static build only: /signin and friends open the sign-in pop-up on the home page from the browser. */
export function AuthRedirect({ view, keep }: { view: AuthView; keep: string[] }) {
  const router = useRouter();
  useEffect(() => {
    const query = Object.fromEntries(new URLSearchParams(window.location.search));
    router.replace(authRedirectUrl(view, query, keep));
  }, [router, view, keep]);
  return null;
}
