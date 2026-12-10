import type { Metadata } from "next";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { ExamPreview } from "@/components/landing/ExamPreview";
import { AnalyticsPreview } from "@/components/landing/AnalyticsPreview";
import { LANDING_PAGES } from "@/utils/sitePages";
import { pageMetadata } from "@/utils/seo";

const TITLE = "How SkillSphere Works: Adaptive Online Tests & Reports";
const DESCRIPTION =
  "See how SkillSphere works: pick a course, take a timed adaptive test, and get a detailed report with your score, accuracy and what to revise next.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["how adaptive tests work", "online mock test steps", "test result analysis", "SkillSphere how it works"],
  path: LANDING_PAGES.howItWorks,
});

/** /how-it-works — the steps, what a test looks like and the report a student gets after it. */
export default function HowItWorksPage() {
  return (
    <MarketingPage
      path={LANDING_PAGES.howItWorks}
      label="How It Works"
      eyebrow="How it works"
      title="How SkillSphere works"
      description="From choosing your course to a clear report after every test: here is what a student does and sees."
      seoName={TITLE}
    >
      <HowItWorks />
      <ExamPreview />
      <AnalyticsPreview />
    </MarketingPage>
  );
}
