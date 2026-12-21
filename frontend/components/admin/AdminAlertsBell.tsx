"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "@/hooks/usePathname";
import { useRouter } from "@/hooks/useNavRouter";
import { Bell, CheckCheck, ChevronRight, ShieldAlert } from "lucide-react";
import { testLogService, type TestLogAttempt } from "@/services/testLog.service";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

/**
 * Bell in the admin top bar: flagged tests (left the screen / tab-switch warnings) nobody has looked at
 * yet. Opening one opens its test log, which marks it reviewed. Shown only to those who can see Test logs.
 */
export function AdminAlertsBell() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<TestLogAttempt[]>([]);
  const [marking, setMarking] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    testLogService
      .list({ flagged: true, unreviewed: true })
      .then((r) => {
        setTotal(r.meta.total);
        setItems(r.data);
      })
      .catch(() => undefined);
  }, []);

  // Check now, on every page change (opening a log reviews it), every 2 minutes and when the tab comes back.
  useEffect(() => {
    load();
  }, [load, pathname]);
  useEffect(() => {
    const t = setInterval(load, 120_000);
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const openItem = (a: TestLogAttempt) => {
    setOpen(false);
    setItems((list) => list.filter((x) => x.id !== a.id));
    setTotal((n) => Math.max(0, n - 1));
    router.push(`/dashboard/test-logs/${a.id}`);
  };

  const markAll = async () => {
    setMarking(true);
    try {
      await testLogService.reviewFlagged();
      setItems([]);
      setTotal(0);
    } catch {
      load();
    } finally {
      setMarking(false);
    }
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={total ? `Notifications, ${total} new` : "Notifications"}
        aria-expanded={open}
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
          total > 0 ? "text-accent-400 hover:bg-navy-50" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
          open && "bg-navy-50 text-navy-900",
        )}
      >
        <Bell className="h-[18px] w-[18px]" />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white tabular-nums">
            {total > 9 ? "9+" : total}
          </span>
        )}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-lift">
          <div className="flex items-center justify-between gap-2 border-b border-navy-100 px-4 py-3">
            <p className="font-display text-sm font-semibold text-navy-900">{total ? `Flagged tests · ${total} new` : "Notifications"}</p>
            {total > 0 && (
              <button type="button" onClick={() => void markAll()} disabled={marking} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline disabled:opacity-50">
                <CheckCheck className="h-3.5 w-3.5" /> {marking ? "Marking…" : "Mark all reviewed"}
              </button>
            )}
          </div>
          {items.length ? (
            <ul className="max-h-[420px] divide-y divide-navy-100 overflow-y-auto">
              {items.map((a) => {
                const left = a.submitReason === "left_window";
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => openItem(a)} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-surface">
                      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip", left ? "tone-danger" : "tone-warning")}>
                        <ShieldAlert className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-navy-900">{a.student?.name ?? "Deleted student"}</span>
                        <span className="mt-0.5 block truncate text-xs text-navy-500">{a.test.title}</span>
                        <span className="mt-1 block text-[11px] text-navy-400">
                          {left ? "Left the screen" : `${a.warnings} warning${a.warnings === 1 ? "" : "s"}`} · {formatRelative(a.submittedAt ?? a.startedAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-navy-500">No new notifications.</p>
          )}
          <Link
            href="/dashboard/test-logs?flagged=1"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-1 border-t border-navy-100 px-4 py-2.5 text-xs font-semibold text-royal-700 hover:bg-royal-50"
          >
            All flagged tests <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
