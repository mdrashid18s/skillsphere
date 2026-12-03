import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/LegalPage";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, pageMetadata, webPageJsonLd } from "@/utils/seo";

const TITLE = "Privacy Policy";
const DESC = "What data SkillSphere collects, how student test records and payments are protected, and the privacy choices you have.";

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESC, path: "/privacy" });

export default function PrivacyPage() {
  return (
    <>
      <JsonLd data={webPageJsonLd({ name: `${TITLE} · SkillSphere`, description: DESC, path: "/privacy" })} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Privacy policy", path: "/privacy" }])} />
      <LegalPage
      title="Privacy policy"
      updated="27 November 2026"
      intro="What we collect when you use SkillSphere, why we need it, and the choices you have."
      sections={[
        {
          title: "What we collect",
          body: (
            <ul>
              <li>Account details: your name, mobile number, email address and password (stored only as a secure hash).</li>
              <li>Profile details you add: class, board or target exam, city, date of birth and, if you choose, a parent’s name, WhatsApp number and email.</li>
              <li>Test activity: the tests you take, your answers, time spent, scores, percentages and saved questions.</li>
              <li>During a test: whether you left the test screen (switched tab or app, or exited full screen), used for the screen lock and shown to the admin with your result.</li>
              <li>Payments: the package bought and the payment reference. Card, UPI and bank details are handled by our payment partner (Razorpay) and never reach our servers.</li>
              <li>Messages you send through the Contact us page.</li>
              <li>Basic usage data, such as pages visited, to keep the site working and improve it.</li>
            </ul>
          ),
        },
        {
          title: "How we use it",
          body: (
            <ul>
              <li>To run your account, build tests for your class or exam and show your results and progress.</li>
              <li>To send emails you need: verification codes, results and, if you turn them on, weekly progress. If a parent’s WhatsApp number is added, the SkillSphere team may send that parent the student’s progress report (a PDF with study numbers only).</li>
              <li>To activate packages, handle payments and refunds, and reply to your messages.</li>
              <li>To keep tests fair and the platform secure.</li>
            </ul>
          ),
        },
        {
          title: "Who can see it",
          body: (
            <>
              <p>Your details are seen only by you and the SkillSphere team that runs the platform. On the leaderboard, other students preparing for the same class or exam see your name and your scores.</p>
              <p>We do not sell your data. We share it only with services that run the platform for us (email delivery, payments, hosting), and only as much as they need, or when the law requires it.</p>
            </>
          ),
        },
        {
          title: "Cookies and local storage",
          body: <p>We keep your sign-in, language and text-size choices in your browser, and save unsent test answers on your device until they reach our server. We do not use advertising cookies.</p>,
        },
        {
          title: "How long we keep it",
          body: <p>We keep your account and test history while your account is open. Sign-ups never verified are removed after 7 days, and site-usage logs after 180 days. You can ask us to delete your account at any time.</p>,
        },
        {
          title: "Your choices",
          body: (
            <ul>
              <li>Update your profile at any time from My Profile.</li>
              <li>Turn result emails and weekly digests on or off in Settings. Remove your parent’s number in My Profile to stop parent reports.</li>
              <li>Ask us for a copy of your data, or to delete your account, from the Contact us page.</li>
            </ul>
          ),
        },
        {
          title: "Children",
          body: <p>Many of our students are school children. If you are under 18, please use SkillSphere with a parent’s or guardian’s knowledge. Parents can contact us to see or delete their child’s data.</p>,
        },
        {
          title: "Changes to this policy",
          body: <p>If we change this policy, we will update the date at the top of this page; important changes will also be shown on the site.</p>,
        },
      ]}
      />
    </>
  );
}
