import type { MetadataRoute } from "next";
import { SITE_URL } from "@/utils/seo";

/** Public pages are indexed; the student portal, tests and admin panel are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/tests/"],
        disallow: ["/super-admin", "/dashboard", "/test/", "/results/", "/profile", "/subscription", "/notes", "/mistakes", "/leaderboard", "/skill-score", "/onboarding", "/verify-email", "/forgot-password"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
