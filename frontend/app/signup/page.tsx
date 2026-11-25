import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteLink } from "@/components/common/SiteLink";
import { AuthShell } from "@/components/auth/AuthShell";
import { RedirectIfSignedIn } from "@/components/auth/RedirectIfSignedIn";
import { SignupForm } from "@/components/auth/SignupForm";
import { FullPageLoader } from "@/components/common/Feedback";

export const metadata: Metadata = { title: "Create your account" };

export default function SignupPage() {
  return (
    <AuthShell
      step={1}
      title="Create your account"
      subtitle="Name, mobile, email and a password — that’s all. We’ll verify your email with a code."
      footer={
        <>
          Already have an account?{" "}
          <SiteLink href="/signin" className="font-semibold text-navy-900 underline-offset-4 hover:underline">
            Sign in
          </SiteLink>
        </>
      }
    >
      <RedirectIfSignedIn />
      <Suspense fallback={<FullPageLoader />}>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}