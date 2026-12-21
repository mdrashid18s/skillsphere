"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@/hooks/useNavRouter";
import { Bell, BookOpenText, CheckCheck, Crown, Flame, Flag, Info, MessagesSquare, Trophy } from "lucide-react";
import { notificationService, type InAppMessage } from "@/services/gaps.service";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const ICON = { package: Crown, notes: BookOpenText, report: Flag, result: Trophy, streak: Flame, support: MessagesSquare, info: Info } as const;
// Each kind in its own tone: packages & results are rewards (gold), notes are learning (indigo), reports need attention (amber), streaks glow orange, support replies are good news (green).
const TONE = { package: "tone-gold", notes: "tone-indigo", report: "tone-warning", result: "tone-gold", streak: "tone-orange", support: "tone-success", info: "tone-info" } as const;

/** Bell in the student top bar: in-app messages (package approved, new notes, report fixed …). */
export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<InAppMessage[]>([]);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    notificationService
      .list()
      .then((r) => {
        setUnread(r.unread);
        setItems(r.items);
      })
      .catch(() => undefined);
  }, []);

  // Check now, then every 2 minutes and whenever the tab comes back.
  useEffect(() => {
    load();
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

  const openItem = (m: InAppMessage) => {
    if (!m.read) {
      setItems((list) => list.map((x) => (x.id === m.id ? { ...x, read: true } : x)));
      setUnread((n) => Math.max(0, n - 1));
      void notificationService.read(m.id).catch(() => undefined);
    }
    setOpen(false);
    if (m.link) router.push(m.link);
  };

  const readAll = () => {
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    setUnread(0);
    void notificationService.read().catch(() => undefined);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
          // Plain icon like the cart (no box); theme navy while there are unread messages.
          unread > 0 ? "text-accent-400 hover:bg-navy-50" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
          open && "bg-navy-50 text-navy-900",
        )}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white tabular-nums">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-lift">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
            <p className="font-display text-sm font-semibold text-navy-900">Notifications</p>
            {unread > 0 && (
              <button onClick={readAll} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          {items.length ? (
            <ul className="max-h-[420px] divide-y divide-navy-100 overflow-y-auto">
              {items.map((m) => {
                const Icon = ICON[m.kind] ?? Info;
                return (
                  <li key={m.id}>
                    <button onClick={() => openItem(m)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-surface", !m.read && "bg-royal-50/60")}>
                      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip", TONE[m.kind] ?? "tone-info")}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start gap-2">
                          <span className={cn("block text-sm text-navy-900", !m.read && "font-semibold")}>{m.title}</span>
                          {!m.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-400" aria-hidden />}
                        </span>
                        <span className="mt-0.5 block text-xs text-navy-500">{m.body}</span>
                        <span className="mt-1 block text-[11px] text-navy-400">{formatRelative(m.at)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-navy-500">No notifications yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
