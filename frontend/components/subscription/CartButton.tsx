"use client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { cn } from "@/utils/cn";

/** Cart in the student top bar, with the number of packages in it. */
export function CartButton() {
  const { count } = useCart();
  return (
    <Link
      href="/cart"
      aria-label={count ? `Cart, ${count} ${count === 1 ? "package" : "packages"}` : "Cart"}
      className={cn(
        "relative grid h-9 w-9 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
        count ? "bg-royal-50 text-royal-700 hover:bg-royal-100" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
      )}
    >
      <ShoppingCart className="h-[18px] w-[18px]" />
      {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent-400 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white tabular-nums">{count}</span>}
    </Link>
  );
}
