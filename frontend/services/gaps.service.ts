import { http } from "./http";
import { DEMO_MODE } from "@/utils/config";

/* ------------------------------------------------------------------ coupons */

export interface CouponQuote {
  code: string;
  description: string | null;
  listPrice: number;
  discount: number;
  finalPrice: number;
}

export interface AdminCoupon {
  id: string;
  code: string;
  description: string | null;
  type: "percent" | "flat";
  value: number;
  planId: string | null;
  planName: string | null;
  maxUses: number | null;
  maxUsesPerStudent: number;
  usedCount: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export type CouponInput = Omit<AdminCoupon, "id" | "planName" | "usedCount">;

export const couponService = {
  quote: (planId: string, code: string): Promise<CouponQuote> => http.post("/subscription/coupon", { planId: Number(planId), code }),
  list: (): Promise<AdminCoupon[]> => http.get("/admin/coupons"),
  save: (input: CouponInput, id?: string): Promise<AdminCoupon> => (id ? http.put(`/admin/coupons/${id}`, input) : http.post("/admin/coupons", input)),
  setStatus: (id: string, isActive: boolean): Promise<{ id: string; isActive: boolean }> => http.put(`/admin/coupons/${id}/status`, { isActive }),
  remove: (id: string): Promise<AdminCoupon | undefined> => http.delete(`/admin/coupons/${id}`),
};

/* ------------------------------------------------------------------ notifications (bell) */

export interface InAppMessage {
  id: string;
  kind: "package" | "notes" | "report" | "result" | "streak" | "support" | "info";
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  at: string;
}

export const notificationService = {
  list: (): Promise<{ unread: number; items: InAppMessage[] }> => (DEMO_MODE ? Promise.resolve({ unread: 0, items: [] }) : http.get("/notifications")),
  read: (id?: string): Promise<{ unread: number }> => http.post("/notifications/read", id ? { id } : {}),
};

/* ------------------------------------------------------------------ refunds */

export const adminGapsService = {
  refund: (subscriptionId: string, amount?: number, note?: string) => http.post(`/admin/subscriptions/${subscriptionId}/refund`, { amount, note }),
};
