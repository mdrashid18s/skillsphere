"use client";

import { RequireAuth } from "@/components/common/RequireAuth";
import { OnboardingFlow } from "@/components/dashboard/OnboardingFlow";

export default function OnboardingPage() {
  return (
    <RequireAuth>
      <main id="main">
        <OnboardingFlow />
      </main>
    </RequireAuth>
  );
}
