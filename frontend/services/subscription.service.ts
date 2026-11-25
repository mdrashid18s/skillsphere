import type { AccessSummary, AdminSubscriptions, Plan, PlanInput, Subscription } from "@/types/subscription";
import { ApiError } from "@/types/api";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";

const demoPlan = (id: string, category: "class" | "entrance", name: string, price: number, scope: string, level: number | null = null): Plan => ({
  id,
  category,
  classId: category === "class" ? id : null,
  classLevel: level,
  examId: category === "entrance" ? id : null,
  scopeName: scope,
  name,
  description: `${name} test package with notes`,
  price,
  testCount: price <= 299 ? 30 : price <= 499 ? 50 : price <= 699 ? 75 : price <= 999 ? 100 : price <= 1499 ? 120 : 150,
  features: ["Chapter-wise notes", "Detailed solutions & result analysis", "Skill score & topic mastery"],
  durationDays: null,
  isActive: true,
});
const DEMO_PLANS: Plan[] = [
  demoPlan("e1", "entrance", "NEET", 1499, "NEET UG"),
  demoPlan("e2", "entrance", "JEE Main", 1499, "JEE Main"),
  demoPlan("e3", "entrance", "JEE Advanced", 1999, "JEE Advanced"),
  demoPlan("e4", "entrance", "CUET", 999, "CUET UG"),
  demoPlan("e5", "entrance", "BITSAT", 999, "BITSAT"),
  ...Array.from({ length: 12 }, (_, i) => demoPlan(`c${i + 1}`, "class", `Class ${i + 1}`, i < 5 ? 299 : i < 8 ? 499 : i < 10 ? 699 : 999, `Class ${i + 1}`, i + 1)),
];

/** Demo mode has no server: tests stay unlocked and subscriptions can't be requested. */
const DEMO_SUMMARY: AccessSummary = { freeTestLimit: 5, freeTrack: null, freeUsed: 0, freeRemaining: 5, active: [], pending: [], plans: DEMO_PLANS };
const demoOnly = () => Promise.reject(new ApiError(501, { message: "Subscriptions need the real backend (set NEXT_PUBLIC_DEMO_MODE=false).", code: "demo_mode" }));

/** Student side. */
export const subscriptionService = {
  /** Public pricing (no sign-in needed). */
  publicPlans: (): Promise<{ freeTestLimit: number; plans: Plan[] }> => (DEMO_MODE ? Promise.resolve({ freeTestLimit: 5, plans: DEMO_PLANS }) : http.get("/plans")),
  summary: (): Promise<AccessSummary> => (DEMO_MODE ? Promise.resolve(DEMO_SUMMARY) : http.get("/subscription")),
  request: (planId: string, coupon?: string): Promise<AccessSummary> => (DEMO_MODE ? demoOnly() : http.post("/subscription/requests", { planId: Number(planId), coupon: coupon || undefined })),
};

/** Super admin side (permission subscriptions.manage). */
export const adminSubscriptionService = {
  list: (status: "all" | "pending" | "active" = "all"): Promise<AdminSubscriptions> => (DEMO_MODE ? demoOnly() : http.get("/admin/subscriptions", { query: { status } })),
  approve: (id: string, note?: string): Promise<Subscription> => http.post(`/admin/subscriptions/${id}/approve`, { note }),
  reject: (id: string, note?: string): Promise<Subscription> => http.post(`/admin/subscriptions/${id}/reject`, { note }),
  cancel: (id: string, note?: string): Promise<Subscription> => http.post(`/admin/subscriptions/${id}/cancel`, { note }),
  grant: (studentId: string, planId: string, days?: number, note?: string) => http.post(`/admin/students/${studentId}/subscriptions`, { planId: Number(planId), days, note }),

  plans: (): Promise<Plan[]> => (DEMO_MODE ? Promise.resolve(DEMO_PLANS) : http.get("/admin/plans")),
  savePlan: (input: PlanInput, id?: string): Promise<Plan[]> => (id ? http.put(`/admin/plans/${id}`, input) : http.post("/admin/plans", input)),
  deletePlan: (id: string): Promise<Plan[]> => http.delete(`/admin/plans/${id}`),
  setFreeTests: (limit: number): Promise<{ freeTestLimit: number }> => http.put("/admin/free-tests", { limit }),

  setStudentStatus: (studentId: string, status: "active" | "suspended") => http.put(`/admin/students/${studentId}/status`, { status }),
};

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
