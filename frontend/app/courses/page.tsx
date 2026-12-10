import type { Metadata } from "next";
import { MarketingPage } from "@/components/landing/MarketingPage";
import { Categories } from "@/components/landing/Categories";
import { LANDING_PAGES } from "@/utils/sitePages";
import { pageMetadata } from "@/utils/seo";

const TITLE = "Explore Courses: Classes 1–12 & Entrance Exams";
const DESCRIPTION =
  "Choose your school class (CBSE, ICSE & State boards) or your entrance exam (NEET, JEE, BITSAT, CUET) and practise with chapter-wise and full mock tests.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["online practice tests India", "Class 1 to 12 online tests", "NEET JEE mock tests", "chapter wise MCQ tests", "SkillSphere courses"],
  path: LANDING_PAGES.courses,
});

/** /courses — "Explore Courses" in the main menu: the two tracks, each linking to its classes or exams. */
export default function CoursesPage() {
  return (
    <MarketingPage
      path={LANDING_PAGES.courses}
      label="Explore Courses"
      eyebrow="Explore courses"
      title="Courses"
      description="Pick your school class or your entrance exam. Every course has its own subjects, chapters and tests."
      seoName={TITLE}
    >
      <Categories />
    </MarketingPage>
  );
}
