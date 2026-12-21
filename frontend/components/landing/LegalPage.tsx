import Link from "next/link";
import type { ReactNode } from "react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero } from "@/components/landing/TestsPageParts";
import { LegalToc } from "@/components/landing/LegalToc";

export interface LegalSection {
  title: string;
  body: ReactNode;
}

/** Layout for the policy pages (Privacy, Terms, Refund): hero, a contents list and numbered sections. */
export function LegalPage({ title, intro, updated, sections }: { title: string; intro: string; updated: string; sections: LegalSection[] }) {
  return (
    <>
      <Navbar />
      <main id="main">
        <PageHero crumbs={[{ label: "Home", href: "/" }, { label: title }]} title={title} description={intro}>
          <p className="mt-3 text-sm text-navy-300">Last updated {updated}</p>
        </PageHero>
        <div className="container grid gap-10 py-12 lg:grid-cols-[290px_minmax(0,1fr)] lg:py-16">
          <LegalToc titles={sections.map((s) => s.title)} />
          <article className="max-w-3xl space-y-8">
            {sections.map((s, i) => (
              <section key={s.title} id={`s${i + 1}`} className="scroll-mt-24">
                <h2 className="font-display text-xl font-bold text-navy-900">
                  {i + 1}. {s.title}
                </h2>
                <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-navy-700 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">{s.body}</div>
              </section>
            ))}
            <p className="rounded-2xl border border-navy-100 bg-surface p-5 text-sm text-navy-600">
              Questions about this policy? Write to us from the{" "}
              <Link href="/contact" className="font-semibold text-navy-900 underline-offset-2 hover:underline">
                Contact us
              </Link>{" "}
              page.
            </p>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
