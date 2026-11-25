"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Countdown to a SERVER-issued expiry timestamp.
 * `serverNow` lets us correct for a wrong local clock: offset = serverNow − clientNow at response time.
 * The display is cosmetic; the backend independently rejects late answers and auto-submits.
 */
export function useCountdown(expiresAt: string | null, serverNow: string | null, onExpire?: () => void) {
  const offsetRef = useRef(0);
  const firedRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const compute = () => (expiresAt ? Math.max(0, Math.round((new Date(expiresAt).getTime() - (Date.now() + offsetRef.current)) / 1000)) : 0);
  const [remaining, setRemaining] = useState<number>(compute);

  useEffect(() => {
    if (serverNow) offsetRef.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);

  useEffect(() => {
    if (!expiresAt) return;
    firedRef.current = false;
    const tick = () => {
      const r = compute();
      setRemaining(r);
      if (r <= 0 && !firedRef.current) {
        firedRef.current = true;
        onExpireRef.current?.();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    // Re-sync immediately when the tab becomes visible again (timers are throttled in background tabs).
    const vis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);

  return remaining;
}
