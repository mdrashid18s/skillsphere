import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { ExamPreview } from "@/components/landing/ExamPreview";
import { HighlightsBar } from "@/components/landing/HighlightsBar";
import { Categories } from "@/components/landing/Categories";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { AnalyticsPreview } from "@/components/landing/AnalyticsPreview";
import { WhyChoose } from "@/components/landing/WhyChoose";
import { Faq } from "@/components/landing/Faq";
import { Pricing } from "@/components/landing/Pricing";
import { Footer } from "@/components/landing/Footer";
import { JsonLd } from "@/components/common/JsonLd";
import { DEFAULT_DESCRIPTION, DEFAULT_KEYWORDS, DEFAULT_TITLE, pageMetadata, webPageJsonLd } from "@/utils/seo";

export const metadata: Metadata = pageMetadata({
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  keywords: DEFAULT_KEYWORDS,
  path: "/",
});

/**
 * Home page, in the order a student asks: what can I practise (courses) → how does it work →
 * what a test looks like → what I get after it → why here → what it costs → questions.
 */
export default function LandingPage() {
  return (
    <>
      <JsonLd data={webPageJsonLd({ name: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: "/" })} />
      <Navbar />
      <main id="main">
        <Hero />
        <HighlightsBar />
        <Categories />
        <HowItWorks />
        <ExamPreview />
        <AnalyticsPreview />
        <WhyChoose />
        <Pricing />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
