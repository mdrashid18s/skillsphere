"use client";

import { useEffect, useState, type ReactNode } from "react";
import { animate, motion } from "framer-motion";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/utils/cn";

interface Props {
  label: string;
  value: number;
  format?: (v: number) => string;
  icon: ReactNode;
  delta?: { value: number; label: string } | null;
  footer?: ReactNode;
  index?: number;
  /** Colour of the number (e.g. skill score red → green). */
  valueColor?: string;
}

/** KPI card (ERP style): navy icon tile with a gold glyph, big number, optional trend and footer. */
export function StatTile({ label, value, format = (v) => String(Math.round(v)), icon, delta, footer, index = 0, valueColor }: Props) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const c = animate(0, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setN });
    return () => c.stop();
  }, [value]);
  const up = (delta?.value ?? 0) >= 0;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }} className="group relative overflow-hidden rounded-2xl border border-navy-100/80 bg-white p-5 shadow-card transition hover:shadow-soft">
      <span className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-primary-50 transition group-hover:bg-accent-50" aria-hidden />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-navy-500">{label}</p>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy-900 text-accent-300 shadow-[0_6px_14px_-6px_rgba(24,32,47,0.5)] [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>
      </div>
      <p className="relative mt-2 font-display text-[30px] font-bold leading-none tabular-nums text-navy-900" style={valueColor ? { color: valueColor } : undefined}>{format(n)}</p>
      {delta && delta.value !== 0 && (
        <p className={cn("relative mt-2.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", up ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-600")}>
          {up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
          {up ? "+" : ""}
          {delta.value} <span className="font-normal text-navy-500">{delta.label}</span>
        </p>
      )}
      {footer && <div className="relative mt-3">{footer}</div>}
    </motion.div>
  );
}
