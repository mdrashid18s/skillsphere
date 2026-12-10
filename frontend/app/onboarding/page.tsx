"use client";

import { useState } from "react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { StudentShell } from "@/components/dashboard/StudentShell";
import { FirstTimeDashboard } from "@/components/dashboard/FirstTimeDashboard";
import { OnboardingFlow } from "@/components/dashboard/OnboardingFlow";
import { useAuth } from "@/contexts/AuthContext";
import { greetingName } from "@/utils/format";
import { cn } from "@/utils/cn";

function OnboardingWithDashboardBackdrop() {
  const { user } = useAuth();
  const [step, setStep] = useState(0);

  return (
    <div className="relative min-h-screen overflow-hidden bg-white">
      {/* Show the Student Portal Dashboard behind Steps 1 & 2; keep Step 0 (Welcome) on a clean white screen */}
      {step > 0 && (
        <div className="pointer-events-none h-screen select-none overflow-hidden blur-[2px] saturate-[0.9]" aria-hidden="true" inert>
          <StudentShell>
            <FirstTimeDashboard name={greetingName(user?.name ?? "")} />
          </StudentShell>
        </div>
      )}

      <main
        id="main"
        className={cn(
          "fixed inset-0 z-50 overflow-y-auto transition-colors duration-300",
          step > 0 ? "bg-navy-950/30 backdrop-blur-[3px]" : "bg-white",
        )}
      >
        <OnboardingFlow onStepChange={setStep} />
      </main>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <RequireAuth>
      <OnboardingWithDashboardBackdrop />
    </RequireAuth>
  );
}
