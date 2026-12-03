import type { MetadataRoute } from "next";
import { DEFAULT_DESCRIPTION, SITE_NAME } from "@/utils/seo";

/** Web App Manifest for installability, mobile browsers and Google Chrome metadata. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — Adaptive Online Test Portal`,
    short_name: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#18202F",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
    ],
  };
}
