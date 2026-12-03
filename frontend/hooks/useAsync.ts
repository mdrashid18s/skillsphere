"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/types/api";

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
  const skipFirstFetch = useRef(Boolean(initialData));

  useEffect(() => {
    if (!enabled) return;
    if (skipFirstFetch.current && nonce === 0) {
      skipFirstFetch.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    loaderRef
      .current()
      .then((d) => !cancelled && setDataState(d))
      .catch((e: unknown) => !cancelled && setError(e instanceof ApiError ? e : new ApiError(500, { message: e instanceof Error ? e.message : "Something went wrong" })))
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
