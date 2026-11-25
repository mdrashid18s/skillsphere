import type { Metadata } from "next";
import { Suspense } from "react";
import { GraduationCap, ShieldCheck } from "lucide-react";
import { SiteLink } from "@/components/common/SiteLink";
import { AuthShell } from "@/components/auth/AuthShell";
import { RedirectIfSignedIn } from "@/components/auth/RedirectIfSignedIn";
import { SigninForm } from "@/components/auth/SigninForm";
import { FullPageLoader } from "@/components/common/Feedback";

export const metadata: Metadata = { title: "Sign in" };

/** One sign-in for everyone: students land on their dashboard, the super admin on the admin panel. */
export default function SigninPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          One login for
          <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-navy-700 ring-1 ring-inset ring-navy-100">
            <GraduationCap className="h-3.5 w-3.5 text-accent-600" /> Students
          </span>
          &amp;
          <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-navy-700 ring-1 ring-inset ring-navy-100">
            <ShieldCheck className="h-3.5 w-3.5 text-accent-600" /> Super admin
          </span>
        </span>
      }
      footer={
        <>
          New to SkillSphere?{" "}
          <SiteLink href="/signup" className="font-semibold text-navy-900 underline-offset-4 hover:underline">
            Create a free account
          </SiteLink>
        </>
      }
    >
      <RedirectIfSignedIn />
      <Suspense fallback={<FullPageLoader />}>
        <SigninForm />
      </Suspense>
    </AuthShell>
  );
}
