import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** Section title with the theme eyebrow: navy blue rule + small caps, navy heading. */
export function SectionHeading({ eyebrow, title, description, align = "center", className }: { eyebrow: string; title: ReactNode; description?: ReactNode; align?: "center" | "left"; className?: string }) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      <p className="inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.22em] text-royal-600">
        <span className="h-px w-8 bg-accent-400" aria-hidden />
        {eyebrow}
        {align === "center" && <span className="h-px w-8 bg-accent-400" aria-hidden />}
      </p>
      <h2 className="mt-3 text-[27px] font-bold leading-tight tracking-[-0.015em] text-navy-900 sm:text-[32px]">{title}</h2>
      {description && <p className="mt-2.5 text-[16px] leading-relaxed text-navy-500">{description}</p>}
    </div>
  );
}
