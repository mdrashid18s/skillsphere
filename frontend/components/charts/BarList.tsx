"use client";

import { motion } from "framer-motion";
import { cn } from "@/utils/cn";

export interface BarItem {
  label: string;
  value: number;
  max?: number;
  color?: string;
  meta?: string;
  /** Text shown after the value, e.g. a status label. */
  tag?: string;
}

/** Horizontal bars, label + value as text (never colour-only), animated on mount. */
export function BarList({ items, format = (v) => `${Math.round(v)}%`, className, defaultMax = 100 }: { items: BarItem[]; format?: (v: number) => string; className?: string; defaultMax?: number }) {
  return (
    <ul className={cn("space-y-3.5", className)}>
      {items.map((it, i) => {
        const pct = Math.max(2, Math.min(100, (it.value / (it.max ?? defaultMax)) * 100));
        return (
          <li key={it.label} className="group" title={`${it.label}: ${format(it.value)}${it.meta ? ` · ${it.meta}` : ""}`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium text-navy-800">{it.label}</span>
              <span className="shrink-0 tabular-nums text-navy-600">
                <span className="font-semibold text-navy-900">{format(it.value)}</span>
                {it.tag && <span className="ml-1.5 text-xs text-navy-500">{it.tag}</span>}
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
          </li>
        );
      })}
    </ul>
  );
}
