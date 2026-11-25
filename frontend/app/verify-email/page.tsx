import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteLink } from "@/components/common/SiteLink";
import { AuthShell } from "@/components/auth/AuthShell";
import { VerifyEmailForm } from "@/components/auth/VerifyEmailForm";
import { FullPageLoader } from "@/components/common/Feedback";

export const metadata: Metadata = { title: "Verify your email" };

export default function VerifyEmailPage() {
  return (
    <AuthShell
      step={2}
      title="Verify your email"
      subtitle="Enter the 6-digit code we sent you."
      footer={
        <>
          Wrong email or number?{" "}
          <SiteLink href="/signup?edit=1" className="font-semibold text-navy-900 underline-offset-4 hover:underline">
            Edit your details
          </SiteLink>
        </>
      }
    >
      <Suspense fallback={<FullPageLoader />}>
        <VerifyEmailForm />
      </Suspense>
    </AuthShell>
  );
}
