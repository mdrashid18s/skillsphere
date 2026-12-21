"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/types/api";

/** Built by deploy/make-build.ps1 as static files for shared hosting. */
const STATIC_BUILD = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export interface AsyncState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
  setData: (updater: T | ((prev: T | null) => T)) => void;
}

/** Run an async loader on mount / when deps change, optionally seeded with SSR initialData. */
export function useAsync<T>(loader: () => Promise<T>, deps: unknown[] = [], enabled = true, initialData: T | null = null): AsyncState<T> {
  const [data, setDataState] = useState<T | null>(initialData);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(enabled && !initialData);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  // The static build (shared hosting) baked initialData in at build time: show it at once, then fetch
  // the live data quietly (no loader, and a failed fetch keeps what is shown).
  const skipFirstFetch = useRef(Boolean(initialData) && !STATIC_BUILD);
  const quietFirstFetch = useRef(Boolean(initialData) && STATIC_BUILD);

  useEffect(() => {
    if (!enabled) return;
    if (skipFirstFetch.current && nonce === 0) {
      skipFirstFetch.current = false;
      return;
    }
    let cancelled = false;
    const quiet = quietFirstFetch.current && nonce === 0;
    quietFirstFetch.current = false;
    if (!quiet) {
      setLoading(true);
      setError(null);
    }
    loaderRef
      .current()
      .then((d) => !cancelled && setDataState(d))
      .catch((e: unknown) => !cancelled && !quiet && setError(e instanceof ApiError ? e : new ApiError(500, { message: e instanceof Error ? e.message : "Something went wrong" })))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce, enabled]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((u: T | ((prev: T | null) => T)) => setDataState((prev) => (typeof u === "function" ? (u as (p: T | null) => T)(prev) : u)), []);

  return { data, error, loading, reload, setData };
}
