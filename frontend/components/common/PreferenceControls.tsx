"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { usePrefs, type FontSize } from "@/contexts/PreferencesContext";
import type { Locale } from "@/utils/i18n";
import { cn } from "@/utils/cn";

const SIZES: { v: FontSize; label: string; cls: string; key: "prefs.smaller" | "prefs.default" | "prefs.larger" }[] = [
  { v: "small", label: "A−", cls: "text-[12px]", key: "prefs.smaller" },
  { v: "medium", label: "A", cls: "text-[14px]", key: "prefs.default" },
  { v: "large", label: "A+", cls: "text-[16px]", key: "prefs.larger" },
];

/** A− · A · A+ — text size for the whole site. `dark` for use on a dark bar. */
export function FontSizeControl({ dark = false }: { dark?: boolean }) {
  const { fontSize, setFontSize, t } = usePrefs();
  return (
    <div role="group" aria-label={t("prefs.textSize")} className={cn("hidden items-center rounded-lg p-0.5 sm:inline-flex", dark ? "border border-white/20" : "bg-navy-50 ring-1 ring-inset ring-navy-100")}>
      {SIZES.map((s) => {
        const on = fontSize === s.v;
        return (
          <button
            key={s.v}
            type="button"
            aria-pressed={on}
            title={t(s.key)}
            aria-label={t(s.key)}
            onClick={() => setFontSize(s.v)}
            className={cn(
              "grid h-7 min-w-[30px] place-items-center rounded-md px-1.5 font-semibold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
              s.cls,
              on ? (dark ? "bg-white text-navy-900" : "bg-white text-navy-900 shadow-[0_1px_2px_rgba(16,24,40,0.1)] ring-1 ring-navy-100") : dark ? "text-white/70 hover:text-white" : "text-navy-500 hover:text-navy-900",
            )}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

const LANGS: { v: Locale; label: string }[] = [
  { v: "en", label: "English" },
  { v: "hi", label: "हिंदी" },
];

/** "अ/A" button opening an English / हिंदी menu. */
export function LanguageMenu({ dark = false }: { dark?: boolean }) {
  const { locale, setLocale, t } = usePrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", k);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("prefs.changeLanguage")}
        title={`${t("prefs.language")}: ${locale === "hi" ? "हिंदी" : "English"}`}
        className={cn(
          "grid h-9 w-9 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
          dark ? "border border-white/20 text-white hover:bg-white/10" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
          open && (dark ? "bg-white/10" : "bg-navy-50 text-navy-900"),
        )}
      >
        {/* Translate glyph: अ with a small A tucked bottom-right. */}
        <span aria-hidden className="relative block h-6 w-6 select-none font-semibold leading-none">
          <span className="absolute left-0 top-0 text-[16px]">अ</span>
          <span className="absolute bottom-0 right-0 text-[12px]">A</span>
        </span>
      </button>
      {open && (
        <div role="menu" aria-label={t("prefs.language")} className="absolute right-0 top-full z-50 mt-2 w-40 rounded-xl border border-navy-100 bg-white p-1.5 text-navy-900 shadow-lift">
          {LANGS.map((l) => (
            <button
              key={l.v}
              type="button"
              role="menuitemradio"
              aria-checked={locale === l.v}
              lang={l.v}
              onClick={() => {
                setLocale(l.v);
                setOpen(false);
              }}
              className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm", locale === l.v ? "bg-navy-50 font-semibold" : "hover:bg-surface")}
            >
              {l.label}
              {locale === l.v && <Check className="h-4 w-4 text-royal-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
