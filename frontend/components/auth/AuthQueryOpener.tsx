"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthModal, type AuthModalView } from "@/contexts/AuthModalContext";
import { afterSignIn } from "./RedirectIfSignedIn";

const VIEWS: AuthModalView[] = ["signin", "signup", "verify", "forgot"];

/**
 * Sign-in and sign-up live only in the pop-up (AuthModal). A link with ?auth=signin|signup|verify
 * (what /signin, /signup and /verify-email now redirect to) opens it, with ?next= (where to go after
 * signing in), ?email= and ?ref= (referral code). The query is then removed from the address bar.
 */
export function AuthQueryOpener() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { status, user } = useAuth();
  const { openAuthModal } = useAuthModal();
  const auth = params.get("auth") as AuthModalView | null;

  useEffect(() => {
    if (!auth || !VIEWS.includes(auth) || status === "loading") return;
    const next = params.get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

    // Already signed in: go where they were heading (or their home).
    if (status === "authenticated") {
      router.replace(afterSignIn(user?.role, safeNext));
      return;
    }

    openAuthModal({
      view: auth,
      returnUrl: safeNext ?? undefined,
      email: params.get("email") ?? undefined,
      referralCode: params.get("ref") ?? undefined,
    });

    const rest = new URLSearchParams(params.toString());
    ["auth", "next", "email", "ref"].forEach((k) => rest.delete(k));
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false });
  }, [auth, status, user?.role, params, pathname, router, openAuthModal]);

  return null;
}
