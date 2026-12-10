import { Crown } from "lucide-react";

/**
 * Admin lists: how many plans a student has — a crown with the number (gold when they have one,
 * grey when none), the plan names on hover, and an amber dot when a plan request is waiting.
 * The plans themselves are on the student's page.
 */
export function PlanCount({ plans, pending = [] }: { plans: string[]; pending?: string[] }) {
  const n = plans.length;
  const title = [n ? `${n} plan${n === 1 ? "" : "s"}: ${plans.join(", ")}` : "No plan", pending.length ? `Waiting: ${pending.join(", ")}` : null].filter(Boolean).join("\n");
  return (
    <span className={`relative inline-flex items-center gap-1 text-sm font-bold tabular-nums ${n ? "text-amber-600" : "text-navy-300"}`} title={title}>
      <Crown className="h-4 w-4" fill={n ? "currentColor" : "none"} aria-hidden />
      {n}
      <span className="sr-only">{title}</span>
      {pending.length > 0 && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" aria-hidden />}
    </span>
  );
}
