import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SITE_URL } from "@/utils/seo";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-display", display: "swap", weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  openGraph: { type: "website", siteName: "SkillSphere", locale: "en_IN" },
  keywords: ["online test", "mock test", "NEET mock test", "JEE mock test", "BITSAT mock test", "class wise test", "adaptive test", "CBSE practice test"],
  title: { default: "SkillSphere — Adaptive testing for students", template: "%s · SkillSphere" },
  description: "An intelligent testing platform that adapts to your learning level and helps you improve every day. Class 1–12 and NEET, JEE, BITSAT practice.",
  icons: {
    icon: "/icon.png",
    shortcut: "/favicon.ico",
    apple: "/icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#18202F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`} data-scroll-behavior="smooth">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-soft">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
