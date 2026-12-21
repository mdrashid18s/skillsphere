"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "@/hooks/usePathname";

interface PageSearchContextValue {
  query: string;
  setQuery: (q: string) => void;
  placeholder: string | null;
  registerPageSearch: (placeholder: string) => () => void;
}

const PageSearchContext = createContext<PageSearchContextValue | null>(null);

export function PageSearchProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [placeholder, setPlaceholder] = useState<string | null>(null);

  useEffect(() => {
    setQuery("");
  }, [pathname]);

  const registerPageSearch = useCallback((nextPlaceholder: string) => {
    setPlaceholder(nextPlaceholder);
    return () => setPlaceholder((curr) => (curr === nextPlaceholder ? null : curr));
  }, []);

  return (
    <PageSearchContext.Provider value={{ query, setQuery, placeholder, registerPageSearch }}>
      {children}
    </PageSearchContext.Provider>
  );
}

/**
 * Connects a portal page's filter state to the single Global Search box in the header.
 * Typing in the header search box filters the active page live and also surfaces global results.
 */
export function usePageSearch(placeholder = "Search this page"): [string, (q: string) => void] {
  const ctx = useContext(PageSearchContext);
  const [local, setLocal] = useState("");
  const register = ctx?.registerPageSearch;

  useEffect(() => {
    if (!register) return;
    return register(placeholder);
  }, [register, placeholder]);

  return ctx ? [ctx.query, ctx.setQuery] : [local, setLocal];
}

export function useHeaderSearchBox() {
  return useContext(PageSearchContext);
}
