"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useSite } from "@/contexts/SiteContext";

/** A Link whose path stays inside the current area (usable from server components). */
export function SiteLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { href: to } = useSite();
  return <Link href={to(href)} {...rest} />;
}
