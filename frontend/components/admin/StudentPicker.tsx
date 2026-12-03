"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search, UserRound, X } from "lucide-react";
import { activityService, type ActivityStudent } from "@/services/activity.service";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

/**
 * Search box for one student: type an ID, name, email or mobile, pick from the list.
 * Shows the chosen student as a chip with a clear button.
 */
export function StudentPicker({ value, onChange, meta }: { value: ActivityStudent | null; onChange: (s: ActivityStudent | null) => void; meta?: ReactNode }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ActivityStudent[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setItems([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(() => {
      activityService
        .students(term)
        .then((r) => {
          setItems(r);
          setActive(0);
        })
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (s: ActivityStudent) => {
    onChange(s);
    setQ("");
    setOpen(false);
  };

  if (value) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent-300 bg-accent-50 px-4 py-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl icon-chip text-sm font-bold">{value.name.slice(0, 2).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-navy-900">
            {value.name} <span className="font-normal text-navy-500">· ID {value.id}</span>
          </p>
          <p className="truncate text-xs text-navy-500">
            {value.email}
            {value.mobile ? ` · ${value.mobile}` : ""}
            {value.lastSeen ? ` · last seen ${formatRelative(value.lastSeen)}` : " · no activity yet"}
          </p>
        </div>
        {meta}
        <button onClick={() => onChange(null)} className="inline-flex items-center gap-1 rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-700 hover:border-navy-400">
          <X className="h-3.5 w-3.5" /> All students
        </button>
      </div>
    );
  }

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, items.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter" && items[active]) pick(items[active]);
          else if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Find one student: type their ID, name, email or mobile"
        aria-label="Find a student"
        className="h-12 w-full rounded-2xl border border-navy-200 bg-white pl-11 pr-4 text-sm shadow-card outline-none transition focus:border-navy-400 focus:ring-4 focus:ring-primary-100"
      />
      {open && q.trim() && (
        <ul role="listbox" className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-navy-100 bg-white p-1.5 shadow-lift">
          {loading && !items.length ? (
            <li className="px-3 py-3 text-sm text-navy-500">Searching…</li>
          ) : !items.length ? (
            <li className="px-3 py-3 text-sm text-navy-500">No student found for “{q.trim()}”.</li>
          ) : (
            items.map((s, i) => (
              <li key={s.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(s)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", i === active ? "bg-surface" : "")}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-navy-900">
                      {s.name} <span className="font-normal text-navy-400">· ID {s.id}</span>
                    </span>
                    <span className="block truncate text-xs text-navy-500">
                      {s.email}
                      {s.mobile ? ` · ${s.mobile}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-navy-400">
                    {s.events ? `${s.events} events` : "no activity"}
                    {s.lastSeen && <span className="block">{formatRelative(s.lastSeen)}</span>}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
