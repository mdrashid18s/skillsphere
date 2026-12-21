import { RouteParamGate } from "@/components/common/RouteParamGate";
import { routeStaticParams } from "@/utils/staticParams";

/** Static build: this page is built once with "_" as the studentId (see utils/staticParams.ts). */
export function generateStaticParams() {
  return routeStaticParams("studentId");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RouteParamGate>{children}</RouteParamGate>;
}
