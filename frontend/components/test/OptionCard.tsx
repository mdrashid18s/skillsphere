"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/utils/cn";

export function OptionCard({ selected, onClick, title, description, icon, index = 0, muted = false }: { selected: boolean; onClick: () => void; title: string; description?: string; icon?: ReactNode; index?: number; muted?: boolean }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.03 }}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200",
        selected ? "border-primary-400 bg-primary-50/70 shadow-[0_0_0_4px_rgba(24,32,47,0.10)]" : "border-navy-100 bg-white hover:-translate-y-0.5 hover:border-navy-200 hover:shadow-soft",
        muted && "opacity-60",
      )}
    >
      {icon && <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl transition", selected ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600 group-hover:bg-primary-50 group-hover:text-primary-700")}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-navy-900">{title}</span>
        {description && <span className="mt-0.5 block truncate text-xs text-navy-500">{description}</span>}
      </span>
      <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border transition", selected ? "border-primary-700 bg-primary-700 text-white" : "border-navy-200")}>{selected && <Check className="h-3 w-3" />}</span>
    </motion.button>
  );
}
