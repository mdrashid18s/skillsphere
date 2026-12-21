import { redirect } from "next/navigation";

type Query = Record<string, string | string[] | undefined>;
export type AuthView = "signin" | "signup" | "verify" | "forgot";

/** "/?auth=signin&next=…": the home page with the sign-in pop-up open (keeping where to go next, the email, a referral code). */
export function authRedirectUrl(view: AuthView, query: Query, keep: string[]): string {
  const q = new URLSearchParams({ auth: view });
  for (const k of keep) {
    const v = query[k];
    if (typeof v === "string" && v) q.set(k, v);
  }
  return `/?${q.toString()}`;
}

/**
 * The old /signin, /signup, /verify-email and /forgot-password pages: auth now happens in the
 * pop-up, so these addresses open it on the home page.
 */
export function redirectToAuth(view: AuthView, query: Query, keep: string[]): never {
  redirect(authRedirectUrl(view, query, keep));
}

/** The static build (deploy/make-build.ps1) has no server to redirect: the page does it in the browser. */
export const STATIC_EXPORT = !!process.env.STATIC_EXPORT;
