"use client";

import { Ban, Check, Pipette } from "lucide-react";
import { cn } from "@/utils/cn";
import { palette } from "@/utils/emailColors";
import type { EmailSettings } from "@/types/email";
import { EMAIL_ICONS } from "./icons";

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500 focus-visible:ring-offset-2";

/** Ready colours, and one for any other colour. */
export function ColorPicker({ value, colors, onPick }: { value: string; colors: EmailSettings["colors"]; onPick: (hex: string) => void }) {
  const own = !colors.some((c) => c.hex === value);
  return (
    <>
      <div role="group" aria-label="Colour" className="grid grid-cols-7 justify-items-center gap-y-2.5">
        {colors.map((c) => (
          <button key={c.hex} type="button" title={c.label} aria-label={c.label} aria-pressed={value === c.hex} onClick={() => onPick(c.hex)} style={{ backgroundColor: c.hex, color: palette(c.hex).on }} className={cn("grid h-7 w-7 place-items-center rounded-full", focus, value === c.hex && "ring-2 ring-navy-900 ring-offset-2")}>
            {value === c.hex && <Check className="h-3.5 w-3.5" aria-hidden />}
          </button>
        ))}
        <label title="Any other colour" className={cn("relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full text-white focus-within:ring-2 focus-within:ring-royal-500 focus-within:ring-offset-2", own && "ring-2 ring-navy-900 ring-offset-2")} style={{ background: own ? value : "conic-gradient(#EF4444, #EAB308, #22C55E, #06B6D4, #3B82F6, #A855F7, #EF4444)", color: own ? palette(value).on : "#FFFFFF" }}>
          <Pipette className="h-3.5 w-3.5 drop-shadow" aria-hidden />
          <input type="color" aria-label="Any other colour" value={value} onChange={(e) => onPick(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>
      <p className="mt-2 text-[12.5px] text-navy-500">
        {own ? <>Your own colour: <span className="font-mono font-semibold text-navy-700">{value}</span></> : "The last circle opens every colour."}
      </p>
    </>
  );
}

/** The picture above the heading. */
export function IconPicker({ value, icons, color, onPick }: { value: string | null; icons: EmailSettings["icons"]; color: string; onPick: (icon: string | null) => void }) {
  const c = palette(color);
  const options: { key: string | null; label: string }[] = [{ key: null, label: "No icon" }, ...icons];
  return (
    <div role="group" aria-label="Icon" className="grid grid-cols-7 gap-1">
      {options.map((o) => {
        const Icon = o.key === null ? Ban : EMAIL_ICONS[o.key];
        const on = value === o.key;
        return (
          Icon && (
            <button key={o.key ?? "none"} type="button" title={o.label} aria-label={o.label} aria-pressed={on} onClick={() => onPick(o.key)} style={on ? { backgroundColor: c.base, color: c.on } : undefined} className={cn("grid aspect-square place-items-center rounded-lg text-navy-600", focus, !on && "hover:bg-navy-100")}>
              <Icon className="h-[17px] w-[17px]" aria-hidden />
            </button>
          )
        );
      })}
    </div>
  );
}
