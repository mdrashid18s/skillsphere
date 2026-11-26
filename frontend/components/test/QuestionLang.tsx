"use client";

import { useCallback, useEffect, useState } from "react";
import { usePrefs } from "@/contexts/PreferencesContext";
import { cn } from "@/utils/cn";

const KEY = "ss_question_lang";
const EVENT = "ss-question-lang";

/**
 * Hindi-medium questions: the language questions are shown in (separate from the site language,
 * so a student can read the site in English and answer in Hindi). Defaults to the site language.
 * Questions without a Hindi version always show in English.
 */
export function useQuestionLang() {
  const { locale } = usePrefs();
  const [stored, setStored] = useState<"en" | "hi" | null>(null);

  useEffect(() => {
    const read = () => {
      try {
        const v = localStorage.getItem(KEY);
        setStored(v === "en" || v === "hi" ? v : null);
      } catch {
        setStored(null);
      }
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);

  const hindi = (stored ?? locale) === "hi";
  const setHindi = useCallback((on: boolean) => {
    try {
      localStorage.setItem(KEY, on ? "hi" : "en");
    } catch {
      /* not remembered in private mode */
    }
    setStored(on ? "hi" : "en");
    window.dispatchEvent(new Event(EVENT));
  }, []);

  /** The Hindi text when Hindi is on and the question has it, else the English text. */
  const pick = useCallback((en: string, hi?: string | null) => (hindi && hi ? hi : en), [hindi]);

  return { hindi, setHindi, pick };
}

/** EN | हिं switch for question language. Hidden when none of the questions has Hindi text. */
export function QuestionLangToggle({ available = true, className }: { available?: boolean; className?: string }) {
  const { hindi, setHindi } = useQuestionLang();
  if (!available) return null;
  return (
    <div role="group" aria-label="Question language" translate="no" className={cn("inline-flex rounded-lg border border-navy-200 bg-white p-0.5 text-xs font-semibold", className)}>
      {[
        { on: false, label: "EN", title: "Questions in English" },
        { on: true, label: "हिं", title: "प्रश्न हिंदी में" },
      ].map((o) => (
        <button
          key={o.label}
          type="button"
          title={o.title}
          aria-pressed={hindi === o.on}
          onClick={() => setHindi(o.on)}
          className={cn("rounded-md px-2.5 py-1 transition", hindi === o.on ? "bg-navy-900 text-white" : "text-navy-600 hover:text-navy-900")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
