import { RouteParamGate } from "@/components/common/RouteParamGate";
import { routeStaticParams } from "@/utils/staticParams";

/** Static build: this page is built once with "_" as the attemptId (see utils/staticParams.ts). */
export function generateStaticParams() {
  return routeStaticParams("attemptId");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RouteParamGate>{children}</RouteParamGate>;
}
