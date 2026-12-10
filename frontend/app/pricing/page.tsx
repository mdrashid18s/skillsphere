import type { Metadata } from "next";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { Pricing } from "@/components/landing/Pricing";
import { Faq } from "@/components/landing/Faq";
import { LANDING_PAGES } from "@/utils/sitePages";
import { pageMetadata } from "@/utils/seo";

const TITLE = "Pricing: Free Mock Tests & Affordable Test Packages";
const DESCRIPTION =
  "Start with free tests, then pick a package for your class or entrance exam. Clear prices, no hidden charges, and answers to common questions.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["SkillSphere pricing", "free mock tests", "online test series price", "NEET JEE test package price", "class tests package"],
  path: LANDING_PAGES.pricing,
});

/** /pricing — the free tests, the packages for each course, and the FAQ. */
export default function PricingPage() {
  return (
    <MarketingPage
      path={LANDING_PAGES.pricing}
      label="Pricing"
      eyebrow="Pricing"
      title="Simple, fair pricing"
      description="Your first tests are free. After that, choose the package for your class or exam."
      seoName={TITLE}
    >
      <Pricing />
      <Faq />
    </MarketingPage>
  );
}
