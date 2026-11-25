import { Clock, Crown, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { cn } from "@/utils/cn";

/** Shown when every free test is used and there is no package with tests left. */
export function SubscribeBanner({ pending = false, className }: { pending?: boolean; className?: string }) {
  return (
    <div className={cn("no-hover relative mb-6 overflow-hidden rounded-2xl border border-navy-900 bg-navy-900 p-5 text-white shadow-card sm:p-6", className)}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent-400/15" aria-hidden />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-400 text-navy-900">
            {pending ? <Clock className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
          </span>
          <div>
            <p className="font-display text-lg font-bold">{pending ? "Your package request is waiting for approval" : "Your free tests are over"}</p>
            <p className="mt-0.5 text-sm text-navy-200">
              {pending ? "Tests unlock as soon as the admin approves it." : "Please subscribe for more tests: pick a package of tests and notes for your exam or class."}
            </p>
          </div>
        </div>
        <ButtonLink href="/subscription" variant="accent" leftIcon={<Crown className="h-4 w-4" />} className="shrink-0">
          {pending ? "View my plan" : "Subscribe now"}
        </ButtonLink>
      </div>
    </div>
  );
}
