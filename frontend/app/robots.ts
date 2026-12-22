import type { MetadataRoute } from "next";
import { SITE_URL } from "@/utils/seo";

// Built once (also for the static build, deploy/make-build.ps1).
export const dynamic = "force-static";

/** Public landing and catalog pages are indexed; private student, exam-session, auth and admin routes are blocked. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/courses", "/how-it-works", "/pricing", "/about", "/classes", "/tests/", "/contact", "/privacy", "/terms", "/refund-policy", "/site-map"],
        disallow: [
          "/dashboard/",
          "/dashboard",
          "/dashboard/",
          "/dashboard",
          "/test/",
          "/results/",
          "/profile",
          "/subscription",
          "/announcements",
          "/leaderboard",
          "/cart",
          "/receipt/",
          "/thank-you",
          "/onboarding",
          "/verify-email",
          "/forgot-password",
          "/signin",
          "/signup",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
