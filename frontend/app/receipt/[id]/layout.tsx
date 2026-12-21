import type { Metadata } from "next";
import { RequireAuth } from "@/components/common/RequireAuth";
import { RouteParamGate } from "@/components/common/RouteParamGate";
import { NOINDEX_ROBOTS } from "@/utils/seo";
import { routeStaticParams } from "@/utils/staticParams";

export const metadata: Metadata = { title: "Receipt", robots: NOINDEX_ROBOTS };

/** Static build: this page is built once with "_" as the id (see utils/staticParams.ts). */
export function generateStaticParams() {
  return routeStaticParams("id");
}

/** A clean page (no portal chrome) so the receipt prints / saves to PDF on its own. */
export default function ReceiptLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <RouteParamGate>{children}</RouteParamGate>
    </RequireAuth>
  );
}