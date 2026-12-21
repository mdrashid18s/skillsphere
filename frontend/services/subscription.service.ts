import type { AccessSummary, AdminSubscriptions, Plan, PlanInput, PlanMeta, PlanResetPreview, Subscription } from "@/types/subscription";
import { ApiError } from "@/types/api";
import { DEMO_MODE } from "@/utils/config";
import { http, tokenStore } from "./http";

const makeTiers = (idPrefix: string, category: "class" | "entrance", name: string, scope: string, level: number | null = null): Plan[] => [
  {
    id: `${idPrefix}-basic`,
    category,
    classId: category === "class" ? idPrefix : null,
    classLevel: level,
    examId: category === "entrance" ? idPrefix : null,
    scopeName: scope,
    name: `${name} Basic`,
    description: `${name} Basic package (30 tests & notes)`,
    price: 99,
    testCount: 30,
    features: [
      "30 Practice tests for your syllabus",
      "Chapter & topic-wise tests",
      "Step-by-step detailed solutions",
      "Overall percentage & topic mastery",
    ],
    durationDays: null,
    isActive: true,
  },
  {
    id: `${idPrefix}-inter`,
    category,
    classId: category === "class" ? idPrefix : null,
    classLevel: level,
    examId: category === "entrance" ? idPrefix : null,
    scopeName: scope,
    name: `${name} Intermediate`,
    description: `${name} Intermediate package (75 tests + practice tests)`,
    price: 149,
    testCount: 75,
    features: [
      "75 Practice tests for your syllabus",
      "Practice tests from any topics you pick",
      "Topic tests to make every topic strong",
      "Step-by-step detailed solutions",
      "Target score & weak area insights",
    ],
    durationDays: null,
    isActive: true,
  },
  {
    id: `${idPrefix}-adv`,
    category,
    classId: category === "class" ? idPrefix : null,
    classLevel: level,
    examId: category === "entrance" ? idPrefix : null,
    scopeName: scope,
    name: `${name} Advance`,
    description: `${name} Advance package (150 tests + practice tests + adaptive tests)`,
    price: 249,
    testCount: 150,
    features: [
      "150 Practice tests for your syllabus",
      "Practice tests from any topics you pick",
      "High-difficulty adaptive challenge papers",
      "Practice tests across all core subjects",
      "Priority detailed solutions & performance gap analysis",
    ],
    durationDays: null,
    isActive: true,
  },
];

export const DEMO_PLANS: Plan[] = [
  ...makeTiers("e1", "entrance", "NEET", "NEET UG"),
  ...makeTiers("e2", "entrance", "JEE Main", "JEE Main"),
  ...makeTiers("e3", "entrance", "JEE Advanced", "JEE Advanced"),
  ...makeTiers("e5", "entrance", "BITSAT", "BITSAT"),
  ...Array.from({ length: 12 }, (_, i) => makeTiers(`c${i + 1}`, "class", `Class ${i + 1}`, `Class ${i + 1}`, i + 1)).flat(),
];

/** Demo mode has no server: tests stay unlocked and subscriptions can't be requested. */
const DEMO_SUMMARY: AccessSummary = { freeTestLimit: 5, freeTrack: null, freeUsed: 0, freeRemaining: 5, active: [], pending: [], plans: DEMO_PLANS };
const demoOnly = () => Promise.reject(new ApiError(501, { message: "Subscriptions need the real backend (set NEXT_PUBLIC_DEMO_MODE=false).", code: "demo_mode" }));

const summaryCache = new Map<string, { at: number; data: AccessSummary }>();
const summaryInflight = new Map<string, Promise<AccessSummary>>();
const SUMMARY_TTL_MS = 5000;

/** Drop the cached subscription summary after checkout, plan request, or test completion. */
export function invalidateSubscriptionCache(): void {
  summaryCache.clear();
  summaryInflight.clear();
}

/** Student side. */
export const subscriptionService = {
  /** Public pricing (no sign-in needed). */
  publicPlans: async (): Promise<{ freeTestLimit: number; plans: Plan[] }> => {
    try {
      const res = await http.get<{ freeTestLimit: number; plans: Plan[] }>("/plans");
      if (res?.plans?.length) return res;
    } catch {}
    return { freeTestLimit: 5, plans: DEMO_PLANS };
  },
  /** `viewAs`: an admin reading one student's free tests and plans (read-only). */
  summary: (track?: "class" | "entrance", viewAs?: string): Promise<AccessSummary> => {
    if (DEMO_MODE) return Promise.resolve(DEMO_SUMMARY);
    const token = tokenStore.get();
    if (!token) {
      return Promise.resolve({
        freeTestLimit: 5,
        freeTrack: track ?? null,
        freeUsed: 0,
        freeRemaining: 5,
        classFreeUsed: 0,
        classFreeRemaining: 5,
        entranceFreeUsed: 0,
        entranceFreeRemaining: 5,
        active: [],
        pending: [],
        plans: [],
      });
    }
    if (viewAs) {
      return http.get("/subscription", { query: track ? { track } : undefined, viewAs });
    }
    const key = `${token}:${track ?? ""}`;
    const hit = summaryCache.get(key);
    if (hit && Date.now() - hit.at < SUMMARY_TTL_MS) return Promise.resolve(hit.data);
    const active = summaryInflight.get(key);
    if (active) return active;
    const req = http
      .get<AccessSummary>("/subscription", { query: track ? { track } : undefined })
      .then((res) => {
        summaryCache.set(key, { at: Date.now(), data: res });
        return res;
      })
      .finally(() => summaryInflight.delete(key));
    summaryInflight.set(key, req);
    return req;
  },
  request: async (planId: string, coupon?: string): Promise<AccessSummary> => {
    if (DEMO_MODE) return demoOnly();
    const res = await http.post<AccessSummary>("/subscription/requests", { planId, coupon: coupon || undefined });
    invalidateSubscriptionCache();
    return res;
  },
};

/** Super admin side (permission subscriptions.manage). */
export const adminSubscriptionService = {
  list: (status: "all" | "pending" | "active" = "all"): Promise<AdminSubscriptions> => (DEMO_MODE ? demoOnly() : http.get("/admin/subscriptions", { query: { status } })),
  approve: (id: string, note?: string): Promise<Subscription> => http.post(`/admin/subscriptions/${id}/approve`, { note }),
  reject: (id: string, note?: string): Promise<Subscription> => http.post(`/admin/subscriptions/${id}/reject`, { note }),
  cancel: (id: string, note?: string): Promise<Subscription> => http.post(`/admin/subscriptions/${id}/cancel`, { note }),

  plans: (): Promise<Plan[]> => (DEMO_MODE ? Promise.resolve(DEMO_PLANS) : http.get("/admin/plans")),
  meta: (): Promise<PlanMeta> =>
    DEMO_MODE
      ? Promise.resolve({
          freeTestLimit: 5,
          featurePresets: ["Adaptive analysis (50–60 min)", "Chapter-wise notes", "Detailed solutions & result analysis", "Overall percentage & topic mastery"],
          testRules: { totalQuestions: 50, durationMinutes: 60, marksPerQuestion: 4, negativeMarks: 1 },
          defaultConfig: { freeTestLimit: 5, testRules: {} },
        })
      : http.get("/admin/plans/meta"),
  /** What "Reset" would change (nothing is changed): price and other differences, plans added / removed. */
  resetPreview: (): Promise<PlanResetPreview> =>
    DEMO_MODE ? Promise.resolve({ isDefault: true, changed: [], added: [], removed: [] }) : http.get("/admin/plans/reset-preview"),
  resetDefaults: (): Promise<{ message: string; plans: Plan[] }> => (DEMO_MODE ? Promise.resolve({ message: "Reset in demo", plans: DEMO_PLANS }) : http.post("/admin/plans/reset-defaults")),
  batchUpdate: (plans: Array<{ id: string; price: number; testCount?: number | null; features?: string[]; isActive?: boolean; durationDays?: number | null }>): Promise<Plan[]> =>
    http.post("/admin/plans/batch-update", { plans }),
  savePlan: (input: PlanInput, id?: string): Promise<Plan[]> => (id ? http.put(`/admin/plans/${id}`, input) : http.post("/admin/plans", input)),
  setPlanStatus: (id: string, isActive: boolean): Promise<{ id: string; isActive: boolean }> => http.put(`/admin/plans/${id}/status`, { isActive }),
  deletePlan: (id: string): Promise<Plan[]> => http.delete(`/admin/plans/${id}`),
  setFreeTests: (limit: number): Promise<{ freeTestLimit: number }> => http.put("/admin/free-tests", { limit }),

  setStudentStatus: (studentId: string, status: "active" | "suspended") => http.put(`/admin/students/${studentId}/status`, { status }),
};

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
