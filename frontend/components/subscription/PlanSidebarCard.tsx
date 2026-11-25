"use client";

import { usePathname } from "next/navigation";
import { Crown, Sparkles } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { ButtonLink } from "@/components/common/Button";
import { usePrefs } from "@/contexts/PreferencesContext";

/** Sidebar card: free tests left (on the student's free track) and their plans. */
export function PlanSidebarCard() {
  const pathname = usePathname();
  const { data } = useAsync(() => subscriptionService.summary(), [pathname]);
  const { t } = usePrefs();
  const limit = data?.freeTestLimit ?? 5;
  const left = data?.freeRemaining ?? limit;
  // No free tests left and no package with tests: ask to subscribe.
  const over = left === 0 && !data?.active.length;

  return (
    <div className="mt-3 rounded-2xl border border-accent-200/70 bg-[linear-gradient(180deg,#FFFBF3,#F8EFDC)] p-4">
      {data?.active.length ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <Crown className="h-4 w-4 shrink-0 text-accent-600" /> {data.active.map((s) => s.planName).join(", ")}
        </p>
      ) : (
        <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <Sparkles className="h-4 w-4 text-accent-600" /> {t("free.title")}
        </p>
      )}
      <div className="mt-3">
        <div className="flex justify-between text-xs">
          <span className="text-navy-500">{data?.freeTrack ? t(data.freeTrack === "class" ? "free.classTests" : "free.entranceTests") : t("free.classOrEntrance")}</span>
          <span className="font-semibold text-navy-900">{t("free.left", { n: left })}</span>
        </div>
        <div className="mt-1 h-1.5 rounded-full bg-navy-900/10">
          <div className="h-1.5 rounded-full bg-accent-400" style={{ width: `${Math.round(((limit - left) / Math.max(1, limit)) * 100)}%` }} />
        </div>
      </div>
      {data && over && <p className="mt-3 text-xs font-semibold text-danger-700">{t("free.subscribe")}</p>}
      <ButtonLink href="/subscription" variant="accent" size="sm" className="mt-4 w-full">
        {data?.active.length ? t("free.myPlans") : over ? t("free.subscribeNow") : t("free.viewPlans")}
      </ButtonLink>
    </div>
  );
}
