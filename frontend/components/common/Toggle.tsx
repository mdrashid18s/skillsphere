"use client";

import { cn } from "@/utils/cn";

/** A few choices side by side, one of them on, e.g. Write · Preview. */
export interface ToggleOption {
  value: string;
  label: string;
}

export function Toggle({ label, value, options, onChange, className }: { label: string; value: string; options: ToggleOption[]; onChange: (value: string) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex h-10 items-stretch rounded-xl bg-navy-50 p-1 ring-1 ring-inset ring-navy-100", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
            value === o.value ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:text-navy-900",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
