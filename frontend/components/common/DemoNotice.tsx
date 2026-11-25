import { FlaskConical } from "lucide-react";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";

/** Honest indicator that data is sample data kept in this browser, not on a server. */
export function DemoNotice({ className, compact }: { className?: string; compact?: boolean }) {
  if (!DEMO_MODE) return null;
  return (
    <div className={cn("inline-flex items-center gap-1.5 rounded-full border border-warning-500/25 bg-warning-50 px-2.5 py-1 text-xs font-medium text-warning-700", className)} title="Demo mode: sample data stored only in this browser. Nothing is sent to a server.">
      <FlaskConical className="h-3.5 w-3.5" aria-hidden />
      {compact ? "Demo" : "Demo mode · data stays in this browser"}
    </div>
  );
}
