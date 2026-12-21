"use client";

import { PageHeader } from "@/components/dashboard/StudentShell";
import { ChangePasswordCard } from "@/components/common/ChangePasswordCard";
import { TwoFactorCard } from "@/components/admin/TwoFactorCard";

export default function AdminAccountPage() {
  return (
    <>
      <PageHeader title="Account" description="Your password and 2-step sign-in." />
      <div className="grid max-w-3xl gap-3">
        <TwoFactorCard />
        <ChangePasswordCard compact />
      </div>
    </>
  );
}
