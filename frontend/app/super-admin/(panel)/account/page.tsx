"use client";

import { PageHeader } from "@/components/dashboard/StudentShell";
import { ChangePasswordCard } from "@/components/common/ChangePasswordCard";
import { TwoFactorCard } from "@/components/admin/TwoFactorCard";

export default function AdminAccountPage() {
  return (
    <>
      <PageHeader title="Account" description="Password and 2-step sign-in for the super admin account." />
      <div className="grid max-w-3xl gap-6">
        <TwoFactorCard />
        <ChangePasswordCard />
      </div>
    </>
  );
}
