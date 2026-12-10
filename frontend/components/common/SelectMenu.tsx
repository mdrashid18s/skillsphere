"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/utils/cn";

export interface SelectMenuOption {
  value: string;
  label: string;
  /** Small text on the right of the option (e.g. the level). */
  hint?: string;
}

interface Props {
  options: SelectMenuOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * A compact dropdown whose list opens under the button at the button's own width, so it stays
 * inside the card on phones (a native <select> opens as wide as its longest option on desktop
 * browsers). Long labels wrap instead of being cut. Keyboard: arrows, Enter, Escape.
 */
export function SelectMenu({ options, value, onChange, ariaLabel, className }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const toggle = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen((o) => !o);
  };

  const choose = (o: SelectMenuOption) => {
    onChange(o.value);
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return toggle();
      setActive((a) => (e.key === "ArrowDown" ? Math.min(options.length - 1, a + 1) : Math.max(0, a - 1)));
    } else if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      const o = options[active];
      if (o) choose(o);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrap} className={cn("relative min-w-0", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={ariaLabel}
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        onClick={toggle}
        onKeyDown={onKey}
        className="flex h-10 w-full items-center gap-2 rounded-xl border border-navy-200 bg-white px-3 text-left text-sm font-semibold text-navy-800 transition hover:border-navy-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? "Select…"}</span>
        {selected?.hint && <span className="shrink-0 text-xs font-medium text-navy-400">{selected.hint}</span>}
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-navy-400 transition", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={ariaLabel} className="absolute inset-x-0 z-30 mt-1.5 max-h-72 overflow-auto rounded-xl border border-navy-100 bg-white p-1 shadow-soft">
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-opt-${i}`}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-start gap-2 rounded-lg px-3 py-2 text-[13.5px] leading-snug",
                i === active ? "bg-primary-50 text-primary-900" : "text-navy-700",
                o.value === value && "font-semibold",
              )}
            >
              <span className="min-w-0 flex-1 break-words">{o.label}</span>
              {o.hint && <span className="shrink-0 pt-px text-[11.5px] font-medium text-navy-400">{o.hint}</span>}
              {o.value === value && <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
