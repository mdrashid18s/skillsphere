"use client";

import { PageHeader } from "@/components/dashboard/StudentShell";
import { ChangePasswordCard } from "@/components/common/ChangePasswordCard";

export default function AdminAccountPage() {
  return (
    <>
      <PageHeader title="Account" description="Change the password of the super admin account." />
      <div className="max-w-3xl">
        <ChangePasswordCard />
      </div>
    </>
  );
}
