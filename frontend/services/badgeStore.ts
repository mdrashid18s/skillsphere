"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { badgeService, type BadgeSummary } from "./badge.service";

/**
 * The student's badge, shown at once everywhere (dashboard, profile, badges page):
 *  - the last known badge is kept in memory and in the browser (per account), so pages show it
 *    straight away instead of waiting behind the page's other requests;
 *  - it is refreshed in the background (one request at a time; callers share it) and every page
 *    using it updates together.
 */

const KEY = (userId: string) => `ss_badge_${userId}`;
let current: { userId: string; data: BadgeSummary } | null = null;
let inflight: { userId: string; promise: Promise<BadgeSummary | null> } | null = null;
const listeners = new Set<() => void>();

function read(userId: string): BadgeSummary | null {
  if (current?.userId === userId) return current.data;
  try {
    const raw = localStorage.getItem(KEY(userId));
    if (raw) {
      current = { userId, data: JSON.parse(raw) as BadgeSummary };
      return current.data;
    }
  } catch {
    /* private mode or bad data: load from the server */
  }
  return null;
}

function write(userId: string, data: BadgeSummary): void {
  current = { userId, data };
  try {
    // The celebration list is not kept: it must come fresh from the server.
    localStorage.setItem(KEY(userId), JSON.stringify({ ...data, newUnlocks: [] }));
  } catch {
    /* not remembered in private mode */
  }
  listeners.forEach((l) => l());
}

/** Load (or reuse the request already running) and store the result. */
export function refreshMyBadge(userId: string): Promise<BadgeSummary | null> {
  if (inflight?.userId === userId) return inflight.promise;
  const promise = badgeService
    .mine()
    .then((d) => {
      if (d) write(userId, d);
      return d;
    })
    .catch(() => null)
    .finally(() => {
      if (inflight?.promise === promise) inflight = null;
    });
  inflight = { userId, promise };
  return promise;
}

/** The student's badge: the remembered one at once, then the fresh one. */
export function useMyBadge(): { data: BadgeSummary | null; loading: boolean; error: null; reload: () => void } {
  const { user } = useAuth();
  const userId = user?.role === "student" ? String(user.id) : null;
  const [data, setData] = useState<BadgeSummary | null>(() => (userId && typeof window !== "undefined" ? read(userId) : null));
  const [loading, setLoading] = useState(!data);

  useEffect(() => {
    if (!userId) return;
    const sync = () => current?.userId === userId && setData(current.data);
    listeners.add(sync);
    const cached = read(userId);
    if (cached) setData(cached);
    void refreshMyBadge(userId).then((fresh) => {
      if (fresh) setData(fresh);
      setLoading(false);
    });
    return () => {
      listeners.delete(sync);
    };
  }, [userId]);

  // Switched off by the admin: no badge anywhere (dashboard, profile, badges page, celebration).
  const shown = data && data.enabled !== false ? data : null;
  return { data: shown, loading: loading && !data, error: null, reload: () => userId && void refreshMyBadge(userId) };
}
