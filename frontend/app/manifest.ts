import type { MetadataRoute } from "next";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@/utils/seo";
import { withBase } from "@/utils/paths";

// Built once (also for the static build, deploy/make-build.ps1).
export const dynamic = "force-static";

/** Web App Manifest for installability, mobile browsers and Google Chrome metadata. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Adaptive Online Test Portal`,
    short_name: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    start_url: withBase("/"),
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#18202F",
    icons: [
      { src: withBase("/icon.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: withBase("/favicon.ico"), sizes: "48x48", type: "image/x-icon" },
    ],
  };
}
