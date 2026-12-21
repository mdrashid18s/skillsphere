"use client";

import { useId, useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";

import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatKeys } from "@/utils/answerKeys";
import { cn } from "@/utils/cn";

type ExplanationToggleProps = {
  correctOption: string | null | undefined;
  html?: string | null;
  text?: string | null;
};

/** Collapsible "Why X is correct" explanation box, collapsed by default on screen and expanded in print. */
export function ExplanationToggle({ correctOption, html, text }: ExplanationToggleProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  if (!html && !text) return null;

  const formattedKey = formatKeys(correctOption);
  const isPlural = (correctOption ?? "").length > 1;

  return (
    <div className="overflow-hidden rounded-lg border border-royal-100 bg-gradient-to-br from-royal-50/80 to-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12.5px] font-bold text-navy-900 transition hover:bg-royal-50/60"
      >
        <span className="flex items-center gap-1.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-royal-600 text-white">
            <Lightbulb className="h-3 w-3" />
          </span>
          <span>
            Why {formattedKey} {isPlural ? "are" : "is"} correct
          </span>
        </span>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-navy-400 transition-transform print:hidden", open && "rotate-180")}
          aria-hidden
        />
      </button>
      <div id={panelId} className={cn("px-3 pb-2.5 pt-0.5", !open && "hidden print:block")}>
        <QuestionContent html={html} text={text} className="text-[12.5px] leading-snug text-navy-700" />
      </div>
    </div>
  );
}
