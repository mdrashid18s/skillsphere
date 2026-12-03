import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/landing/LegalPage";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, pageMetadata, webPageJsonLd } from "@/utils/seo";

const TITLE = "Terms of Use";
const DESC = "The rules for using SkillSphere: student accounts, free tests, timed test conduct, packages and Razorpay payments.";

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESC, path: "/terms" });

export default function TermsPage() {
  return (
    <>
      <JsonLd data={webPageJsonLd({ name: `${TITLE} · SkillSphere`, description: DESC, path: "/terms" })} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Terms of use", path: "/terms" }])} />
      <LegalPage
      title="Terms of use"
      updated="27 November 2026"
      intro="By creating an account or using SkillSphere, you agree to these terms."
      sections={[
        {
          title: "Your account",
          body: (
            <ul>
              <li>Give your real name and a working email and mobile number. One account per student.</li>
              <li>Keep your password private. You are responsible for what happens in your account.</li>
              <li>We may suspend an account that breaks these terms or misuses the platform.</li>
            </ul>
          ),
        },
        {
          title: "Free tests and packages",
          body: (
            <ul>
              <li>Every new student gets a number of free tests, usable for any class or entrance exam.</li>
              <li>After that, tests come with a package for one class or exam. Each package gives a fixed number of tests (topic tests and practice tests).</li>
              <li>Prices, tests per package and what each package includes are shown on the plans page before you pay, and may change for new purchases.</li>
            </ul>
          ),
        },
        {
          title: "Taking tests",
          body: (
            <ul>
              <li>Tests are timed by our server. When time is up, the test is submitted automatically.</li>
              <li>Where the screen lock is on, the test runs in full screen. Leaving the test screen gives a warning; once the warnings are used up, the test is submitted automatically.</li>
              <li>A test can run on one device at a time. Do not share questions or use unfair means.</li>
            </ul>
          ),
        },
        {
          title: "Results and percentages",
          body: <p>Scores, percentages, leaderboards and analysis are practice indicators to help you prepare. They are not official marks or a prediction of any board or entrance exam result.</p>,
        },
        {
          title: "Content",
          body: <p>Questions, solutions, notes and the site itself belong to SkillSphere. You may use them for your own practice only; copying, selling or sharing them is not allowed. Practice and exam-pattern papers are made by us and are not official past papers.</p>,
        },
        {
          title: "Payments and refunds",
          body: (
            <p>
              Payments are processed by Razorpay. Refunds follow our{" "}
              <Link href="/refund-policy" className="font-semibold text-navy-900 underline-offset-2 hover:underline">
                refund policy
              </Link>
              .
            </p>
          ),
        },
        {
          title: "Availability",
          body: <p>We work to keep SkillSphere running at all times, but there may be short breaks for maintenance or problems outside our control. Your saved answers are kept and a running test continues when you reconnect, within the test time.</p>,
        },
        {
          title: "Changes",
          body: <p>We may update these terms. The date at the top shows the latest version; continuing to use SkillSphere means you accept it.</p>,
        },
      ]}
      />
    </>
  );
}
