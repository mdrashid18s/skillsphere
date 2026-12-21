import { routeStaticParams } from "@/utils/staticParams";

/** Static build: this page is built once with "_" as the courseId (see utils/staticParams.ts). */
export function generateStaticParams() {
  return routeStaticParams("courseId");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
