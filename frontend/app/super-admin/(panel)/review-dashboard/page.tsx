"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Every role's dashboard (including reviewer and super admin) lives cleanly at /dashboard. */
export default function ReviewDashboardPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard");
  }, [router]);

  return null;
}
