import type { Metadata } from "next";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, pageMetadata, webPageJsonLd } from "@/utils/seo";

const TITLE = "Contact Us";
const DESC = "Questions about tests, payments or your account? Send the SkillSphere team a message and we'll reply quickly by email.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESC,
  keywords: ["contact SkillSphere", "SkillSphere support", "online test portal help", "payment refund help"],
  path: "/contact",
});

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={webPageJsonLd({ name: `${TITLE} · SkillSphere`, description: DESC, path: "/contact", type: "ContactPage" })} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Contact us", path: "/contact" }])} />
      {children}
    </>
  );
}
