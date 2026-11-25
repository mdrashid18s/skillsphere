"use client";

import { motion } from "framer-motion";
import { cn } from "@/utils/cn";

export function ProgressBar({ value, className, tone = "primary", label }: { value: number; className?: string; tone?: "primary" | "accent" | "success" | "warning" | "danger"; label?: string }) {
  const color = { primary: "bg-primary-600", accent: "bg-accent-500", success: "bg-success-500", warning: "bg-warning-500", danger: "bg-danger-500" }[tone];
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-navy-100", className)} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={cn("h-full rounded-full", color)} initial={{ width: 0 }} animate={{ width: `${v}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}
