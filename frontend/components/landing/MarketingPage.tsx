import type { ReactNode } from "react";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { PageHero } from "./TestsPageParts";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, webPageJsonLd } from "@/utils/seo";

/**
 * A page of the public site that a main-menu item opens (Explore Courses, How It Works, Pricing, About):
 * the navbar, a dark header with breadcrumbs, the page's sections and the footer, plus its
 * WebPage and breadcrumb structured data.
 */
export function MarketingPage({
  path,
  label,
  eyebrow,
  title,
  description,
  seoName,
  children,
}: {
  /** The page's URL, e.g. "/pricing". */
  path: string;
  /** Its menu / breadcrumb name, e.g. "Pricing". */
  label: string;
  eyebrow?: string;
  title: string;
  description: string;
  /** The name in structured data (defaults to the title). */
  seoName?: string;
  children: ReactNode;
}) {
  return (
    <>
      <JsonLd data={webPageJsonLd({ name: seoName ?? title, description, path })} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: label, path }])} />
      <Navbar />
      <main id="main">
        <PageHero crumbs={[{ label: "Home", href: "/" }, { label }]} eyebrow={eyebrow} title={title} description={description} />
        {children}
      </main>
      <Footer />
    </>
  );
}
