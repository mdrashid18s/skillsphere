import { useSyncExternalStore } from "react";
import { currentSection, type Section } from "./sectionSites";

export * from "./sectionSites";

const noSubscribe = () => () => undefined;

/** The section this page is on, safe in rendering: null on the server and in the first (hydrating) render. */
export function useSection(): Section | null {
  return useSyncExternalStore(noSubscribe, currentSection, () => null);
}
