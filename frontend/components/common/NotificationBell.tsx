"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "@/hooks/useNavRouter";
import { Bell, CheckCheck, Crown, Flame, Flag, Info, Megaphone, MessagesSquare, Trophy } from "lucide-react";
import { notificationService, type InAppMessage } from "@/services/gaps.service";
import { ANNOUNCEMENTS_READ_EVENT, announcementService, type Announcement } from "@/services/announcement.service";
import { PhotoMark, PriorityBadge, PriorityIcon } from "@/components/announcements/AnnouncementParts";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const ICON = { package: Crown, report: Flag, result: Trophy, streak: Flame, support: MessagesSquare, info: Info } as const;
// Each kind in its own tone: packages & results are rewards (gold), reports need attention (amber), streaks glow orange, support replies are good news (green).
const TONE = { package: "tone-gold", report: "tone-warning", result: "tone-gold", streak: "tone-orange", support: "tone-success", info: "tone-info" } as const;

type Tab = "announcements" | "updates";

/**
 * Bell in the student top bar, with two tabs: announcements from the admin (latest few; the rest on
 * the Announcements page) and personal updates (package approved, report fixed …).
 * The red count is both unread numbers together.
 */
export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("announcements");
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<InAppMessage[]>([]);
  const [newsUnread, setNewsUnread] = useState(0);
  const [news, setNews] = useState<Announcement[]>([]);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    notificationService
      .list()
      .then((r) => {
        setUnread(r.unread);
        setItems(r.items);
      })
      .catch(() => undefined);
    announcementService
      .list({ perPage: 6 })
      .then((r) => {
        setNewsUnread(r.unread);
        setNews(r.data);
      })
      .catch(() => undefined);
  }, []);

  // Check now, then every 2 minutes, whenever the tab comes back and when an announcement page is read.
  useEffect(() => {
    load();
    const t = setInterval(load, 120_000);
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener(ANNOUNCEMENTS_READ_EVENT, load);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener(ANNOUNCEMENTS_READ_EVENT, load);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = () => {
    if (!open) setTab(newsUnread > 0 || unread === 0 ? "announcements" : "updates");
    setOpen((o) => !o);
  };

  const openItem = (m: InAppMessage) => {
    if (!m.read) {
      setItems((list) => list.map((x) => (x.id === m.id ? { ...x, read: true } : x)));
      setUnread((n) => Math.max(0, n - 1));
      void notificationService.read(m.id).catch(() => undefined);
    }
    setOpen(false);
    if (m.link) router.push(m.link);
  };

  // The announcement opens on its own page, which marks it read (and fires ANNOUNCEMENTS_READ_EVENT).
  const openNews = (a: Announcement) => {
    if (!a.read) {
      setNews((list) => list.map((x) => (x.id === a.id ? { ...x, read: true } : x)));
      setNewsUnread((n) => Math.max(0, n - 1));
    }
    setOpen(false);
    router.push(`/announcements/${a.id}`);
  };

  const readAll = () => {
    if (tab === "announcements") {
      setNews((list) => list.map((x) => ({ ...x, read: true })));
      setNewsUnread(0);
      void announcementService.readAll().catch(() => undefined);
      return;
    }
    setItems((list) => list.map((x) => ({ ...x, read: true })));
    setUnread(0);
    void notificationService.read().catch(() => undefined);
  };

  const total = unread + newsUnread;
  const tabUnread = tab === "announcements" ? newsUnread : unread;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={total ? `Notifications, ${total} unread` : "Notifications"}
        aria-expanded={open}
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
          // Plain icon like the cart (no box); theme navy while there are unread messages.
          total > 0 ? "text-accent-400 hover:bg-navy-50" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
          open && "bg-navy-50 text-navy-900",
        )}
      >
        <Bell className="h-[18px] w-[18px]" />
        {total > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger-600 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white tabular-nums">{total > 9 ? "9+" : total}</span>}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-lift">
          <div className="flex items-center justify-between gap-2 border-b border-navy-100 px-3 pt-2">
            <div className="flex min-w-0" role="tablist" aria-label="Notifications">
              {(
                [
                  ["announcements", "Announcements", newsUnread],
                  ["updates", "Updates", unread],
                ] as const
              ).map(([key, label, n]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={cn("-mb-px inline-flex items-center gap-1.5 border-b-2 px-2 pb-2 pt-1 text-[13px] font-semibold", tab === key ? "border-navy-900 text-navy-900" : "border-transparent text-navy-500 hover:text-navy-800")}
                >
                  {label}
                  {n > 0 && <span className="rounded-full bg-danger-50 px-1.5 text-[11px] text-danger-700 tabular-nums">{n > 9 ? "9+" : n}</span>}
                </button>
              ))}
            </div>
            {tabUnread > 0 && (
              <button onClick={readAll} className="mb-1.5 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary-700 hover:underline">
                <CheckCheck className="h-3.5 w-3.5" /> <span className="max-[359px]:hidden">Mark all read</span>
              </button>
            )}
          </div>

          {tab === "announcements" ? (
            <>
              {news.length ? (
                <ul className="max-h-[380px] divide-y divide-navy-100 overflow-y-auto">
                  {news.map((a) => (
                    <li key={a.id}>
                      <button onClick={() => openNews(a)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-surface", !a.read && "bg-royal-50/60")}>
                        <PriorityIcon priority={a.priority} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start gap-2">
                            <span className={cn("block min-w-0 break-words text-sm text-navy-900", !a.read && "font-semibold")}>{a.title}</span>
                            {!a.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-400" aria-hidden />}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block break-words text-xs text-navy-500">{a.content}</span>
                          <span className="mt-1 flex items-center gap-2 text-[11px] text-navy-400">
                            {a.priority !== "normal" && <PriorityBadge priority={a.priority} className="px-1.5 py-0 text-[10px]" />}
                            {a.imageUrl && <PhotoMark className="py-0" />}
                            {a.publishedAt && formatRelative(a.publishedAt)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-navy-500">
                  <Megaphone className="h-5 w-5 text-navy-300" /> No announcements yet.
                </p>
              )}
              <Link href="/announcements" onClick={() => setOpen(false)} className="block border-t border-navy-100 px-4 py-2.5 text-center text-xs font-semibold text-primary-700 hover:bg-surface">
                View all announcements
              </Link>
            </>
          ) : items.length ? (
            <ul className="max-h-[420px] divide-y divide-navy-100 overflow-y-auto">
              {items.map((m) => {
                const Icon = ICON[m.kind as keyof typeof ICON] ?? Info;
                return (
                  <li key={m.id}>
                    <button onClick={() => openItem(m)} className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-surface", !m.read && "bg-royal-50/60")}>
                      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip", TONE[m.kind as keyof typeof TONE] ?? "tone-info")}>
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
            <p className="px-4 py-8 text-center text-sm text-navy-500">No updates yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
