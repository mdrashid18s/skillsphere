"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/utils/cn";

export function OptionCard({ selected, onClick, title, description, icon, index = 0, muted = false, badge }: { selected: boolean; onClick: () => void; title: string; description?: string; icon?: ReactNode; index?: number; muted?: boolean; badge?: ReactNode }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.03 }}
      className={cn(
        "group relative flex h-full w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border p-3.5 text-left transition sm:flex-nowrap sm:p-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200",
        selected ? "border-primary-400 bg-primary-50/70 shadow-[0_0_0_4px_rgba(24,32,47,0.10)]" : "border-navy-100 bg-white hover:-translate-y-0.5 hover:border-navy-200 hover:shadow-soft",
        muted && "opacity-75",
      )}
    >
      {icon && <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl transition sm:h-10 sm:w-10", selected ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600 group-hover:bg-primary-50 group-hover:text-primary-700")}>{icon}</span>}
      <span className="order-last min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-semibold leading-snug text-navy-900 sm:text-base">
          <span className="min-w-0 break-words">{title}</span>
          {badge}
        </span>
        {description && <span className="mt-0.5 block break-words text-xs text-navy-500 sm:truncate">{description}</span>}
      </span>
      <span className={cn("ml-auto grid h-5 w-5 shrink-0 place-items-center rounded-full border transition sm:ml-0", selected ? "border-primary-700 bg-primary-700 text-white" : "border-navy-200")}>{selected && <Check className="h-3 w-3" />}</span>
    </motion.button>
  );
}
