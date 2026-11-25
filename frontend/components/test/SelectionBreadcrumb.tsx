import { ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

export interface Crumb {
  key: string;
  label: string;
  value?: string;
}

/** Visual breadcrumb of the choices made so far; filled crumbs are clickable to jump back. */
export function SelectionBreadcrumb({ crumbs, activeKey, onJump }: { crumbs: Crumb[]; activeKey?: string; onJump?: (key: string) => void }) {
  return (
    <nav aria-label="Your selection" className="overflow-x-auto scrollbar-thin">
      <ol className="flex min-w-max items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => (
          <li key={c.key} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-navy-300" aria-hidden />}
            <button
              type="button"
              disabled={!c.value || !onJump}
              onClick={() => onJump?.(c.key)}
              aria-current={activeKey === c.key ? "step" : undefined}
              className={cn(
                "rounded-full px-3 py-1 capitalize transition",
                c.value ? "bg-navy-900 font-medium text-white hover:bg-navy-800" : "bg-navy-50 text-navy-400",
                activeKey === c.key && !c.value && "bg-accent-100 font-semibold text-navy-900 ring-1 ring-inset ring-accent-400",
              )}
            >
              {c.value ?? c.label}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
