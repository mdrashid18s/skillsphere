import { routeStaticParams } from "@/utils/staticParams";

/** Static build: this page is built once with "_" as the topicId (see utils/staticParams.ts). */
export function generateStaticParams() {
  return routeStaticParams("topicId");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
