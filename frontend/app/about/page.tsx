import type { Metadata } from "next";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { WhyChoose } from "@/components/landing/WhyChoose";
import { HighlightsBar } from "@/components/landing/HighlightsBar";
import { LANDING_PAGES } from "@/utils/sitePages";
import { pageMetadata } from "@/utils/seo";

const TITLE = "About SkillSphere: Adaptive Online Test Platform for Students";
const DESCRIPTION =
  "SkillSphere helps school students and entrance exam aspirants practise smarter with adaptive tests, detailed solutions and progress tracking.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["about SkillSphere", "adaptive test platform India", "online test portal for students", "why SkillSphere"],
  path: LANDING_PAGES.about,
});

/** /about — what SkillSphere is and why students use it. */
export default function AboutPage() {
  return (
    <MarketingPage
      path={LANDING_PAGES.about}
      label="About"
      eyebrow="About us"
      title="About SkillSphere"
      description="An online test platform for school students and entrance exam aspirants: tests that adapt to your level and reports that show what to revise."
      seoName={TITLE}
    >
      <HighlightsBar />
      <WhyChoose />
    </MarketingPage>
  );
}
