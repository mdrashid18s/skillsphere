"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/utils/cn";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

interface Props {
  label: string;
  options: SelectOption[];
  value: string | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}

/** Accessible combobox with type-to-filter (ARIA 1.2 combobox pattern). */
export function SearchableSelect({ label, options, value, onChange, placeholder = "Select…", error, disabled }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.description?.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => setActive(0), [query]);

  const choose = (o: SelectOption) => {
    onChange(o.value);
    setQuery("");
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = filtered[active];
      if (open && o) choose(o);
      else setOpen(true);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrap} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-navy-700">
        {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" aria-hidden />
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && filtered[active] ? `${id}-opt-${active}` : undefined}
          aria-invalid={!!error || undefined}
          disabled={disabled}
          value={open ? query : (selected?.label ?? "")}
          placeholder={selected?.label ?? placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKey}
          className={cn(
            "h-11 w-full rounded-xl border bg-white pl-10 pr-10 text-[15px] text-navy-900 placeholder:text-navy-400 transition focus:outline-none focus:ring-4 disabled:bg-navy-50",
            error ? "border-danger-500/70 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
          )}
        />
        <ChevronDown className={cn("pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400 transition", open && "rotate-180")} aria-hidden />
      </div>
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-30 mt-1.5 max-h-64 w-full overflow-auto rounded-xl border border-navy-100 bg-white p-1 shadow-soft">
          {filtered.length === 0 && <li className="px-3 py-2.5 text-sm text-navy-400">No matches for “{query}”</li>}
          {filtered.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onMouseEnter={() => setActive(i)}
              className={cn("flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm", i === active ? "bg-primary-50 text-primary-900" : "text-navy-700")}
            >
              <span>
                <span className="font-medium">{o.label}</span>
                {o.description && <span className="block text-xs text-navy-400">{o.description}</span>}
              </span>
              {o.value === value && <Check className="h-4 w-4 text-primary-600" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1.5 text-[13px] text-danger-600">{error}</p>}
    </div>
  );
}
