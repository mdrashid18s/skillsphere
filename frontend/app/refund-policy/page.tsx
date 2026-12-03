import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/landing/LegalPage";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, pageMetadata, webPageJsonLd } from "@/utils/seo";

const TITLE = "Refund Policy";
const DESC = "When and how SkillSphere refunds a digital test package, including eligibility, timelines and Razorpay processing.";

export const metadata: Metadata = pageMetadata({ title: TITLE, description: DESC, path: "/refund-policy" });

export default function RefundPolicyPage() {
  return (
    <>
      <JsonLd data={webPageJsonLd({ name: `${TITLE} · SkillSphere`, description: DESC, path: "/refund-policy" })} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Refund policy", path: "/refund-policy" }])} />
      <LegalPage
      title="Refund policy"
      updated="27 November 2026"
      intro="Packages are digital and start working as soon as they are activated. Here is when we refund and how."
      sections={[
        {
          title: "Try before you buy",
          body: <p>Every student gets free tests first, so you can see the tests, solutions and analysis before paying for a package.</p>,
        },
        {
          title: "When we refund",
          body: (
            <ul>
              <li>You were charged but the package was not activated.</li>
              <li>You were charged more than once for the same purchase.</li>
              <li>You bought the wrong package by mistake and have not taken any test from it; tell us within 7 days of the purchase.</li>
              <li>A problem on our side stopped you from using the package, and we could not fix it.</li>
            </ul>
          ),
        },
        {
          title: "When we don’t refund",
          body: <p>Once tests from a package have been taken, the package is not refundable, as those tests and their solutions have been used. Packages also can’t be refunded because of a change of mind after use, or a test submitted automatically (time up, or leaving the test screen after the warnings).</p>,
        },
        {
          title: "How to ask for a refund",
          body: (
            <p>
              Write to us from the{" "}
              <Link href="/contact" className="font-semibold text-navy-900 underline-offset-2 hover:underline">
                Contact us
              </Link>{" "}
              page with the topic “Payment or package”, your registered email, the package name and the payment reference.
            </p>
          ),
        },
        {
          title: "How refunds are paid",
          body: <p>Approved refunds go back to the original payment method (card, UPI or bank account) through Razorpay. Your bank usually shows it within 5–7 working days after we process it. The refunded package is closed and its remaining tests are removed.</p>,
        },
      ]}
      />
    </>
  );
}
