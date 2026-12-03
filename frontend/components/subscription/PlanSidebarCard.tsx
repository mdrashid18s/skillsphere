"use client";

import { usePathname } from "next/navigation";
import { Crown, Sparkles } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { ButtonLink } from "@/components/common/Button";
import { usePrefs } from "@/contexts/PreferencesContext";
import { cn } from "@/utils/cn";

/** Sidebar card: with a package, the package's tests left; otherwise the free tests left (any class or exam). */
export function PlanSidebarCard() {
  const pathname = usePathname();
  const { data } = useAsync(() => subscriptionService.summary(), [pathname]);
  const { t } = usePrefs();
  const packages = data?.active ?? [];
  const unlimited = packages.some((s) => s.testsLeft === null);
  // With a package: its tests (all packages together); without: the free tests.
  const limit = packages.length ? packages.reduce((n, s) => n + (s.testCount ?? 0), 0) : (data?.freeTestLimit ?? 5);
  const left = packages.length ? packages.reduce((n, s) => n + (s.testsLeft ?? 0), 0) : (data?.freeRemaining ?? limit);
  // No free tests left and no package with tests: ask to subscribe.
  const over = left === 0 && !packages.length;
  const Icon = packages.length ? Crown : Sparkles;

  return (
    // Plans → a light green card; the crown (reward) is gold, free tests sparkle in violet; the bar is emerald.
    <div className={cn("mt-3 rounded-xl border p-3.5", over ? "border-danger-100 bg-danger-50/60" : "border-success-100 bg-success-50/70")}>
      <div className="flex items-center gap-2.5">
        <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg ring-1 ring-inset", packages.length ? "bg-gold-50 text-gold-600 ring-gold-200/80" : "bg-iris-50 text-iris-600 ring-iris-200/80")}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <p className="min-w-0 truncate text-[13px] font-semibold text-navy-900">{packages.length ? packages.map((s) => s.planName).join(", ") : t("free.title")}</p>
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-2 text-[12px]">
          <span className="truncate text-navy-500">{packages.length ? t("free.packageTests") : t("free.classOrEntrance")}</span>
          <span className="shrink-0 font-semibold tabular-nums text-navy-900">{unlimited ? t("free.unlimited") : t("free.left", { n: left })}</span>
        </div>
        {!unlimited && (
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-success-100">
            <div className="h-full rounded-full bg-success-500 transition-[width] duration-500" style={{ width: `${Math.round(((limit - left) / Math.max(1, limit)) * 100)}%` }} />
          </div>
        )}
      </div>
      {data && over && <p className="mt-2.5 text-[12px] font-medium text-danger-700">{t("free.subscribe")}</p>}
      <ButtonLink href="/subscription" variant={over ? "primary" : "outline"} size="sm" className={cn("mt-3 w-full", !over && "border-success-200 text-success-700 hover:border-success-300 hover:bg-success-50 hover:text-success-800")}>
        {packages.length ? t("free.myPlans") : over ? t("free.subscribeNow") : t("free.viewPlans")}
      </ButtonLink>
    </div>
  );
}
