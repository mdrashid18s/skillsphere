import { Navbar } from "@/components/landing/Navbar";
import { RedirectIfSignedIn } from "@/components/auth/RedirectIfSignedIn";
import { Hero } from "@/components/landing/Hero";
import { ExamPreview } from "@/components/landing/ExamPreview";
import { HighlightsBar } from "@/components/landing/HighlightsBar";
import { Categories } from "@/components/landing/Categories";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { AdaptiveTech } from "@/components/landing/AdaptiveTech";
import { AnalyticsPreview } from "@/components/landing/AnalyticsPreview";
import { WhyChoose } from "@/components/landing/WhyChoose";
import { Faq } from "@/components/landing/Faq";
import { Pricing } from "@/components/landing/Pricing";
import { Footer } from "@/components/landing/Footer";

export default function LandingPage() {
  return (
    <>
      <RedirectIfSignedIn />
      <Navbar />
      <main id="main">
        <Hero />
        <HighlightsBar />
        <ExamPreview />
        <Categories />
        <HowItWorks />
        <AdaptiveTech />
        <AnalyticsPreview />
        <WhyChoose />
        <Pricing />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
