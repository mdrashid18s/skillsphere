import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { FullPageLoader } from "@/components/common/Feedback";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a 6-digit code. Enter it with your new password and you're back in.">
      <Suspense fallback={<FullPageLoader />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
