"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

/** Where a signed-in user belongs: students on their dashboard, staff in the admin panel. */
export function homeFor(role: string | undefined): string {
  return role && role !== "student" ? "/super-admin" : "/dashboard";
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
