"use client";

import { useEffect, useId, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "@/hooks/usePathname";

import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/utils/cn";
import { sectionName } from "@/utils/sectionName";
import { Button } from "./Button";

/*
 * One loader per page: every page loader (CardSkeleton / FullPageLoader) registers here and only the
 * first one on screen is drawn; the rest render nothing. When several parts are loading at once, the one
 * loader is named after the page's section ("Loading dashboard…") instead of one part.
 */
const mounted: string[] = [];
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = () => `${mounted.length}|${mounted[0] ?? ""}`;
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function useSoleLoader(label?: string) {
  const id = useId();
  const pathname = usePathname();
  useIsoLayoutEffect(() => {
    mounted.push(id);
    listeners.forEach((fn) => fn());
    return () => {
      const i = mounted.indexOf(id);
      if (i >= 0) mounted.splice(i, 1);
      listeners.forEach((fn) => fn());
    };
  }, [id]);
  const snap = useSyncExternalStore(subscribe, snapshot, () => "0|");
  const bar = snap.indexOf("|");
  const count = Number(snap.slice(0, bar));
  const first = snap.slice(bar + 1);
  const section = `Loading ${sectionName(pathname)}…`;
  return {
    show: !first || first === id,
    label: count > 1 || !label || label === "Loading…" ? section : label,
  };
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-navy-100/70", className)} aria-hidden>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  );
}

/** The loader: a navy ring that turns, centred, with what is loading written under it ("Loading tests…"). */
export function Loader({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-center justify-center gap-3 text-center", className)}>
      <span className="inline-block h-9 w-9 animate-spin rounded-full border-[3px] border-navy-100 border-t-navy-900" aria-hidden />
      <span className="text-[13px] font-medium text-navy-500">{label}</span>
    </div>
  );
}

/**
 * Something still loading: the loader on its own (no card), in the middle of the screen on phones and on
 * the web. It fades in, so a quick load doesn't flash. (`lines` is no longer used; kept so callers needn't change.)
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function CardSkeleton({ lines, className, label }: { lines?: number; className?: string; label?: string }) {
  const sole = useSoleLoader(label);
  if (!sole.show) return null;
  return (
    <div className={cn("grid min-h-[55vh] animate-fade-in place-items-center", className)} aria-busy="true" data-page-loading>
      <Loader label={sole.label} />
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-5 py-8 text-center", className)}>
      {icon && <div className="mb-3 grid h-11 w-11 place-items-center rounded-2xl icon-chip shadow-[0_8px_18px_-8px_rgba(24,32,47,0.55)]">{icon}</div>}
      <h3 className="font-display text-base font-semibold text-navy-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-navy-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center rounded-2xl border border-danger-500/15 bg-danger-50/60 px-5 py-7 text-center", className)}>
      <AlertCircle className="h-8 w-8 text-danger-500" aria-hidden />
      <p className="mt-3 font-semibold text-navy-900">Something went wrong</p>
      <p className="mt-1 max-w-sm text-sm text-navy-600">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-block h-5 w-5 animate-spin rounded-full border-2 border-navy-100 border-t-navy-900", className)} />
  );
}

export function FullPageLoader({ label }: { label?: string }) {
  const sole = useSoleLoader(label);
  if (!sole.show) return null;
  return (
    <div className="grid min-h-[60vh] animate-fade-in-late place-items-center" data-page-loading>
      <Loader label={sole.label} />
    </div>
  );
}
