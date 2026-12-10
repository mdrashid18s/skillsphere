import type { NextConfig } from "next";

/** Security headers on every page: no framing (clickjacking), no MIME sniffing, limited referrer and device access. */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Payment (Razorpay) is allowed; camera, microphone and location are not used.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.razorpay.com\" \"https://api.razorpay.com\")" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  // A production build can go to its own folder (start-fast.bat uses ".next-prod"), so it never
  // overwrites the development server's ".next" while that is running.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // The Skill Score page moved into Performance (its "Skill score" tab); old links and bookmarks land there.
  async redirects() {
    return [
      { source: "/skill-score", destination: "/dashboard/performance?view=skill", permanent: true },
      // Mistakes Revision was folded into Performance → Detailed report (every wrong answer with its solution).
      { source: "/mistakes", destination: "/dashboard/performance?view=detailed", permanent: true },
      { source: "/sitemap", destination: "/site-map", permanent: true },
      { source: "/privacy-policy", destination: "/privacy", permanent: true },
      { source: "/terms-of-use", destination: "/terms", permanent: true },
      // Class pages moved from /tests/class… to /classes… (utils/catalogPaths.ts); old links and search results follow.
      { source: "/tests/class", destination: "/classes", permanent: true },
      { source: "/tests/class/:slug", destination: "/classes/:slug", permanent: true },
    ];
  },
  // /classes… is served by the app/tests/[category] route (category "class"); the address bar keeps /classes.
  // Redirects run first and only on the incoming URL, so this internal rewrite never loops back into them.
  async rewrites() {
    return [
      { source: "/classes", destination: "/tests/class" },
      { source: "/classes/:slug", destination: "/tests/class/:slug" },
    ];
  },
};

export default nextConfig;
