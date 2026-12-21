import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { JsonLd } from "@/components/common/JsonLd";
import { StackTableLabels } from "@/components/common/StackTable";
import { NavigationProgress } from "@/components/common/NavigationProgress";
import { Suspense } from "react";
import { sectionMarkScript } from "@/utils/sectionSites";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_IMAGE,
  DEFAULT_KEYWORDS,
  DEFAULT_TITLE,
  INDEX_ROBOTS,
  organizationJsonLd,
  SITE_NAME,
  SITE_URL,
  webSiteJsonLd,
} from "@/utils/seo";
import { withBase } from "@/utils/paths";

// One typeface for the whole site (headings, numbers and text).
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
// Classes / Entrance sites: marks <html data-section> before the first paint (utils/sectionSites.ts).
const sectionMark = sectionMarkScript();
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: `${SITE_URL}/` }],
  creator: "Areez Software",
  publisher: SITE_NAME,
  category: "Education",
  keywords: DEFAULT_KEYWORDS,
  title: { default: DEFAULT_TITLE, template: `%s · ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  robots: INDEX_ROBOTS,
  formatDetection: { email: false, address: false, telephone: false },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_IN",
    url: `${SITE_URL}/`,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: DEFAULT_IMAGE, width: 1200, height: 630, alt: DEFAULT_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_IMAGE],
  },
  icons: {
    // The tab icon: a 192 px copy of icon.png (43 KB instead of 657 KB, same picture).
    icon: { url: withBase("/icon-192.png"), sizes: "192x192", type: "image/png" },
    shortcut: withBase("/favicon.ico"),
    apple: withBase("/icon.png"),
  },
  manifest: "/manifest.webmanifest",
  ...(googleVerification || bingVerification
    ? {
        verification: {
          ...(googleVerification ? { google: googleVerification } : {}),
          ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
        },
      }
    : {}),
};

export const viewport: Viewport = {
  themeColor: "#18202F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the section script below may add data-section to <html> before React starts.
    <html lang="en-IN" className={sans.variable} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {sectionMark && <script dangerouslySetInnerHTML={{ __html: sectionMark }} />}
        <JsonLd data={organizationJsonLd()} />
        <JsonLd data={webSiteJsonLd()} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-soft">
          Skip to content
        </a>
        <Providers>{children}</Providers>
        <StackTableLabels />
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
      </body>
    </html>
  );
}
