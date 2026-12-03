"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { Plan } from "@/types/subscription";

/**
 * The student's cart: the packages they will pay for together. One package per course (adding another
 * package of the same class or exam replaces it). Kept in this browser, per signed-in student, so it
 * survives a reload; prices are always checked again by the server at checkout.
 */
export interface CartItem {
  planId: string;
  /** "class:12" or "exam:3": one package per course. */
  course: string;
}

interface CartState {
  items: CartItem[];
  count: number;
  has: (planId: string) => boolean;
  /** Adds the package; returns the plan id it replaced (same course), if any. */
  add: (plan: Plan) => string | null;
  remove: (planId: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartState | null>(null);

export const courseOfPlan = (p: Pick<Plan, "classId" | "examId">) => (p.classId ? `class:${p.classId}` : `exam:${p.examId}`);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const key = user ? `ss.cart.${user.id}` : null;
  const [items, setItems] = useState<CartItem[]>([]);

  // Load this student's cart (and drop it on sign-out).
  useEffect(() => {
    if (!key) return setItems([]);
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
      setItems(Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.planId === "string") : []);
    } catch {
      setItems([]);
    }
  }, [key]);

  const save = useCallback(
    (next: CartItem[]) => {
      setItems(next);
      if (!key) return;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* storage blocked: the cart lasts this visit */
      }
    },
    [key],
  );

  const value = useMemo<CartState>(
    () => ({
      items,
      count: items.length,
      has: (planId) => items.some((x) => x.planId === planId),
      add: (plan) => {
        const course = courseOfPlan(plan);
        const replaced = items.find((x) => x.course === course && x.planId !== plan.id)?.planId ?? null;
        save([...items.filter((x) => x.course !== course), { planId: plan.id, course }]);
        return replaced;
      },
      remove: (planId) => save(items.filter((x) => x.planId !== planId)),
      clear: () => save([]),
    }),
    [items, save],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
