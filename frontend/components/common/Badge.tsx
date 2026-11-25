import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

type Tone = "neutral" | "primary" | "violet" | "accent" | "success" | "warning" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-navy-50 text-navy-600 ring-navy-100",
  primary: "bg-primary-50 text-primary-700 ring-primary-100",
  violet: "bg-violet-50 text-violet-700 ring-violet-100",
  accent: "bg-accent-50 text-accent-700 ring-accent-100",
  success: "bg-success-50 text-success-700 ring-success-500/15",
  warning: "bg-warning-50 text-warning-700 ring-warning-500/20",
  danger: "bg-danger-50 text-danger-700 ring-danger-500/15",
};

export function Badge({ tone = "neutral", children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", tones[tone], className)}>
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
