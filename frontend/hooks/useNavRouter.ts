"use client";

import { useMemo } from "react";
import { useRouter as useNextRouter } from "next/navigation";
import { startNavLoader } from "@/components/common/NavigationLoader";

/**
 * next/navigation's router, but push and replace to another page start the page loader at once
 * ("Loading <what was clicked>…"), the same as clicking a link. Use it in place of useRouter.
 */
export function useRouter() {
  const router = useNextRouter();
  return useMemo(
    () => ({
      ...router,
      push: (href: string, options?: Parameters<typeof router.push>[1]) => {
        startNavLoader(href);
        router.push(href, options);
      },
      replace: (href: string, options?: Parameters<typeof router.replace>[1]) => {
        startNavLoader(href);
        router.replace(href, options);
      },
    }),
    [router],
  );
}
