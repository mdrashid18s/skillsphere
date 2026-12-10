"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { LANDING_PAGES } from "@/utils/sitePages";

/*
 * Which area of the site we are in:
 *   /...              → public site + student portal
 *   /super-admin/...  → super admin panel
 * `href(path)` builds links that stay inside the current area.
 */
interface SiteCtx {
  area: "student" | "admin";
  /** Prefix a route with the current area, e.g. href("/students") → "/super-admin/students" in the admin panel. */
  href: (path: string) => string;
  /** Where sign-in lives for this area. */
  signinPath: string;
}

const STUDENT: SiteCtx = { area: "student", href: (p) => p, signinPath: "/signin" };

const SiteContext = createContext<SiteCtx>(STUDENT);

export function useSite(): SiteCtx {
  return useContext(SiteContext);
}

/** Links used by the marketing pages. */
export function useLandingLinks() {
  return {
    home: "/",
    ...LANDING_PAGES,
    /** A section of the home page itself (e.g. the hero's "scroll down" arrow). */
    section: (hash: string) => `/#${hash}`,
    // Sign-in and sign-up are the pop-up: these links open it on the home page.
    signin: "/?auth=signin",
    signup: "/?auth=signup",
    dashboard: "/dashboard",
  };
}

/** Wraps /super-admin/...: links stay inside the admin panel. */
export function AdminAreaProvider({ children }: { children: ReactNode }) {
  const value = useMemo<SiteCtx>(() => ({ area: "admin", href: (p) => `/super-admin${p === "/" ? "" : p}`, signinPath: "/signin" }), []);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}
