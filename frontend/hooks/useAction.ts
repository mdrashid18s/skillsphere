"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/contexts/ToastContext";

/** Runs one change at a time, with a toast for the result. `busy` is the key of the change that is running. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async (key: string, work: () => Promise<unknown>, done: string, detail?: string): Promise<boolean> => {
      setBusy(key);
      try {
        await work();
        toast.success(done, detail);
        return true;
      } catch (e) {
        toast.error("That didn't work", e instanceof Error ? e.message : undefined);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [toast],
  );
  return { busy, run };
}
