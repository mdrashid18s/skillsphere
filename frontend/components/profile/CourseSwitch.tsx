"use client";

import { useState } from "react";
import { ArrowLeftRight, Check } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { courseService, type MyCourse } from "@/services/features.service";
import { cn } from "@/utils/cn";

/**
 * My Profile header → a small course switch: one pill per course the student has (bought packages, the
 * class and exam in the profile, courses with tests). The active one is theme navy; picking another
 * makes the dashboard, performance and tests follow it. Hidden when there is only one course.
 */
export function CourseSwitch({ onSwitch, className }: { onSwitch?: () => void; className?: string } = {}) {
  const { refresh } = useAuth();
  const toast = useToast();
  const { data, setData } = useAsync(() => courseService.mine(), []);
  const [busy, setBusy] = useState<string | null>(null);

  if (!data || data.length < 2) return null;

  const pick = async (c: MyCourse) => {
    if (c.active || busy) return;
    setBusy(`${c.category}-${c.id}`);
    try {
      const r = await courseService.switchTo(c);
      setData(r.courses);
      await refresh();
      onSwitch?.();
      toast.success(`Now showing ${c.name}`, "Your dashboard, performance and tests follow this course.");
    } catch (e) {
      toast.error("Couldn't switch course", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={cn("mt-4 flex flex-wrap items-center gap-2 border-t border-navy-100 pt-3.5", className)}>
      <span className="mr-1 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-navy-500">
        <ArrowLeftRight className="h-3.5 w-3.5 text-royal-600" /> Course:
      </span>
      <div role="radiogroup" aria-label="Switch course" className="flex flex-wrap gap-1.5">
        {data.map((c) => {
          const key = `${c.category}-${c.id}`;
          const note = [c.package ? "Package" : null, c.tests ? `${c.tests} ${c.tests === 1 ? "test" : "tests"}` : "No tests yet"].filter(Boolean).join(" · ");
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={c.active}
              title={note}
              onClick={() => void pick(c)}
              disabled={!!busy}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition disabled:cursor-wait",
                c.active ? "border-accent-400 bg-accent-400 text-white" : "border-navy-200 bg-white text-navy-700 hover:border-accent-400 hover:text-navy-900",
                busy === key && "opacity-60",
              )}
            >
              {c.active && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              {c.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
