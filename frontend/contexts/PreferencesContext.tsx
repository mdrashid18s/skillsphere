"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { translate, type Locale, type MessageKey } from "@/utils/i18n";

export type FontSize = "small" | "medium" | "large";

interface Prefs {
  locale: Locale;
  setLocale: (l: Locale) => void;
  fontSize: FontSize;
  setFontSize: (s: FontSize) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const KEY_LOCALE = "ss_locale";
const KEY_FONT = "ss_font_size";

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode etc. — the choice just isn't remembered */
  }
};

const PrefsContext = createContext<Prefs>({ locale: "en", setLocale: () => undefined, fontSize: "medium", setFontSize: () => undefined, t: (k, v) => translate("en", k, v) });

/** Language (English / हिंदी) and text size (A− / A / A+), remembered in this browser. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  const [fontSize, setFontSizeState] = useState<FontSize>("medium");

  useEffect(() => {
    const l = read(KEY_LOCALE);
    if (l === "en" || l === "hi") setLocaleState(l);
    const f = read(KEY_FONT);
    if (f === "small" || f === "medium" || f === "large") setFontSizeState(f);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    document.documentElement.setAttribute("data-font-size", fontSize);
  }, [fontSize]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    write(KEY_LOCALE, l);
  }, []);
  const setFontSize = useCallback((s: FontSize) => {
    setFontSizeState(s);
    write(KEY_FONT, s);
  }, []);
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);

  const value = useMemo(() => ({ locale, setLocale, fontSize, setFontSize, t }), [locale, setLocale, fontSize, setFontSize, t]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Prefs {
  return useContext(PrefsContext);
}
