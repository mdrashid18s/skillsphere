import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { formatStudentId } from "@/utils/format";

type Tone = "neutral" | "primary" | "violet" | "accent" | "info" | "gold" | "success" | "warning" | "danger";

/** Badges follow the semantic colours (see tailwind.config.ts). */
const tones: Record<Tone, string> = {
  neutral: "bg-navy-50 text-navy-600 ring-navy-100",
  primary: "bg-primary-50 text-primary-700 ring-primary-100",
  violet: "bg-iris-50 text-iris-700 ring-iris-100",
  accent: "bg-royal-50 text-royal-700 ring-royal-100",
  info: "bg-info-50 text-info-700 ring-info-100",
  gold: "bg-gold-50 text-gold-700 ring-gold-200/70",
  success: "bg-success-50 text-success-700 ring-success-500/20",
  warning: "bg-warning-50 text-warning-700 ring-warning-500/20",
  danger: "bg-danger-50 text-danger-700 ring-danger-500/15",
};

export function Badge({ tone = "neutral", children, className, icon, title }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: "easy" | "medium" | "hard" }) {
  const map = { easy: { tone: "success", label: "Easy" }, medium: { tone: "warning", label: "Medium" }, hard: { tone: "danger", label: "Hard" } } as const;
  const m = map[difficulty];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

/** A student's permanent unique ID, always in brackets and quiet grey, e.g. (SS-0005), so the eye goes to the name. */
export function StudentIdBadge({ id, className }: { id?: string | number | null; className?: string }) {
  const formatted = formatStudentId(id);
  if (!formatted) return null;
  return (
    <span
      translate="no"
      className={cn(
        "inline-flex shrink-0 items-center font-mono text-xs font-medium tabular-nums tracking-tight text-navy-400",
        className,
      )}
    >
      ({formatted})
    </span>
  );
}
