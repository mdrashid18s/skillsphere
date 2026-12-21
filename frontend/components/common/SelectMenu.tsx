"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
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
  buttonClassName?: string;
  /** "sm" matches filter bar controls; "xs" matches tiny inline controls (year/month, rows/page). */
  size?: "xs" | "sm" | "md";
  /** Horizontal alignment of the dropdown when wider than its trigger button. */
  align?: "left" | "right";
}

const BUTTON_SIZES = {
  xs: "h-7 rounded-lg px-2 text-xs font-semibold sm:h-8",
  sm: "h-9 rounded-xl px-2.5 text-[13px] font-medium sm:h-10 sm:px-3 sm:text-sm",
  md: "h-10 rounded-xl px-3 text-sm font-semibold",
} as const;

const ITEM_SIZES = {
  xs: "px-2.5 py-1.5 text-xs",
  sm: "px-2.5 py-1.5 text-[13px]",
  md: "px-3 py-2 text-[13.5px]",
} as const;

/**
 * Custom dropdown rendered into a portal so it is never clipped by overflow-hidden cards and
 * avoids the oversized OS/browser native <select> popup on mobile and responsive views.
 */
export function SelectMenu({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  buttonClassName,
  size = "md",
  align = "left",
}: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value);

  const reposition = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxCap = size === "md" ? 288 : 240;
    const maxHeight = Math.max(120, Math.min(maxCap, openUp ? spaceAbove : spaceBelow));

    const style: CSSProperties = { position: "fixed", zIndex: 70, maxHeight };
    if (openUp) style.bottom = vh - rect.top + 6;
    else style.top = rect.bottom + 6;

    if (size === "md") {
      style.left = Math.max(8, Math.min(rect.left, vw - rect.width - 8));
      style.width = Math.min(rect.width, vw - 16);
    } else {
      const minW = Math.min(rect.width, vw - 16);
      const maxW = Math.min(260, vw - 16);
      style.minWidth = minW;
      style.maxWidth = maxW;
      // If right-aligned or near the right viewport edge, pin to the trigger's right edge.
      if (align === "right" || rect.left + Math.max(minW, 176) > vw - 8) {
        style.right = Math.max(8, vw - rect.right);
      } else {
        style.left = Math.max(8, rect.left);
      }
    }
    setMenuStyle(style);
  }, [align, size]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!wrap.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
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
        className={cn(
          "flex w-full items-center gap-1.5 border border-navy-200 bg-white text-left text-navy-800 transition hover:border-navy-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100",
          BUTTON_SIZES[size],
          buttonClassName,
        )}
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? "Select…"}</span>
        {selected?.hint && <span className="shrink-0 text-xs font-medium text-navy-400">{selected.hint}</span>}
        <ChevronDown className={cn("shrink-0 text-navy-400 transition", size === "xs" ? "h-3.5 w-3.5" : "h-4 w-4", open && "rotate-180")} aria-hidden />
      </button>
      {open &&
        menuStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label={ariaLabel}
            style={menuStyle}
            className="overflow-auto rounded-xl border border-navy-100 bg-white p-1 shadow-soft"
          >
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
                  "flex cursor-pointer items-start gap-2 rounded-lg leading-snug",
                  ITEM_SIZES[size],
                  i === active ? "bg-primary-50 text-primary-900" : "text-navy-700",
                  o.value === value && "font-semibold",
                )}
              >
                <span className="min-w-0 flex-1 break-words">{o.label}</span>
                {o.hint && <span className="shrink-0 pt-px text-[11.5px] font-medium text-navy-400">{o.hint}</span>}
                {o.value === value && <Check className={cn("mt-0.5 shrink-0 text-primary-600", size === "xs" ? "h-3.5 w-3.5" : "h-4 w-4")} aria-hidden />}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}
