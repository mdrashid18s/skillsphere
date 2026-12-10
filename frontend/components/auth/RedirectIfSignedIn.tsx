"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

/** Where a signed-in user belongs: students on their dashboard, staff in the admin panel. */
export function homeFor(role: string | undefined): string {
  if (role === "reviewer") return "/super-admin/review-dashboard";
  return role && role !== "student" ? "/super-admin" : "/dashboard";
}

/**
 * Where to go right after signing in: the page they were heading to, unless it belongs to the other
 * side (an admin heading to a student page such as /dashboard goes to the admin panel instead).
 */
export function afterSignIn(role: string | undefined, returnUrl: string | null | undefined): string {
  if (!returnUrl) return homeFor(role);
  const staff = !!role && role !== "student";
  if (staff && !returnUrl.startsWith("/super-admin")) return homeFor(role);
  if (!staff && returnUrl.startsWith("/super-admin")) return homeFor(role);
  return returnUrl;
}

/**
 * Put on the landing, sign-in and sign-up pages: someone who is already signed in goes
 * straight to their dashboard instead of seeing these pages again.
 */
export function RedirectIfSignedIn() {
  const { status, user } = useAuth();
  const router = useRouter();
  // Only a session that already existed when the page opened (loading → authenticated).
  // A sign-in made on this page (guest → authenticated) is redirected by the form itself.
  const prev = useRef(status);

  useEffect(() => {
    if (status === "authenticated" && prev.current !== "guest") router.replace(homeFor(user?.role));
    prev.current = status;
  }, [status, user?.role, router]);

  return null;
}
