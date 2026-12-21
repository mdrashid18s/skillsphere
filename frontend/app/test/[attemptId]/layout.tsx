import type { Metadata } from "next";
import { RouteParamGate } from "@/components/common/RouteParamGate";
import { NOINDEX_ROBOTS } from "@/utils/seo";
import { routeStaticParams } from "@/utils/staticParams";

export const metadata: Metadata = { title: "Mock test", robots: NOINDEX_ROBOTS };

/** Static build: this page is built once with "_" as the attemptId (see utils/staticParams.ts). */
export function generateStaticParams() {
  return routeStaticParams("attemptId");
}

export default function AttemptLayout({ children }: { children: React.ReactNode }) {
  return <RouteParamGate>{children}</RouteParamGate>;
}