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
    ];
  },
};

export default nextConfig;
