"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

export interface BarItem {
  label: string;
  value: number;
  max?: number;
  color?: string;
  meta?: string;
  /** Text shown after the value, e.g. a status label. */
  tag?: string;
  /** The whole row opens this page. */
  href?: string;
}

/** Horizontal bars, label + value as text (never colour-only), animated on mount. */
export function BarList({
  items,
  format = (v) => `${Math.round(v)}%`,
  className,
  defaultMax = 100,
  cards = false,
}: {
  items: BarItem[];
  format?: (v: number) => string;
  className?: string;
  defaultMax?: number;
  /** Render each bar in its own standalone card instead of one shared list. */
  cards?: boolean;
}) {
  return (
    <ul className={cn(cards ? "grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3.5", className)}>
      {items.map((it, i) => {
        const pct = Math.max(2, Math.min(100, (it.value / (it.max ?? defaultMax)) * 100));
        const body = (
          <>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className={cn("min-w-0 break-words font-medium leading-snug text-navy-800 sm:truncate", it.href && "group-hover:text-royal-700 group-hover:underline")}>{it.label}</span>
              <span className="flex shrink-0 items-center tabular-nums text-navy-600">
                <span className="font-semibold text-navy-900">{format(it.value)}</span>
                {it.tag && <span className="ml-1.5 text-xs text-navy-500">{it.tag}</span>}
                {it.href && <ChevronRight className="ml-1 h-4 w-4 self-center text-navy-400 transition group-hover:translate-x-0.5 group-hover:text-navy-700" aria-hidden />}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-navy-100/80">
              <motion.div
                className="h-full rounded-full transition-[filter] group-hover:brightness-110"
                style={{ backgroundColor: it.color ?? "#355c9e" }}
                initial={{ width: 0 }}
                whileInView={{ width: `${pct}%` }}
                viewport={{ once: true }}
                transition={{ duration: 0.9, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            {it.meta && <p className="mt-1 text-xs text-navy-400">{it.meta}</p>}
          </>
        );
        const title = `${it.label}: ${format(it.value)}${it.meta ? ` · ${it.meta}` : ""}`;
        return (
          <li
            key={it.label}
            className={cn("group", cards && "overflow-hidden rounded-xl border border-navy-100 bg-white shadow-card transition hover:border-navy-200")}
            title={title}
          >
            {it.href ? (
              <Link
                href={it.href}
                className={cn(
                  "block transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300",
                  cards ? "p-3.5 hover:bg-navy-50/40 focus-visible:ring-inset" : "-mx-2 rounded-xl px-2 py-1.5 hover:bg-navy-50",
                )}
              >
                {body}
              </Link>
            ) : cards ? (
              <div className="p-3.5">{body}</div>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}
