import { ApiError } from "@/types/api";
import { API_BASE_URL } from "@/utils/config";
import { http, tokenStore } from "./http";

export type PaymentStatus = "pending" | "success" | "failed" | "refunded" | "cancelled";
export type AnalyticsPreset = "today" | "7d" | "this_month" | "last_month" | "this_year" | "custom" | "month";
export type AnalyticsGranularity = "daily" | "monthly" | "yearly";
export type ExportReportType = "transactions" | "monthly" | "daily" | "student" | "pending" | "failed" | "plan";

/** Converts integer paise cleanly into display INR (`₹249` or `₹249.50`). */
export function formatPaise(paise: number | null | undefined): string {
  const safe = Math.round(paise ?? 0);
  const rupees = safe / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: safe % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export interface RevenueSummary {
  cards: {
    todayRevenue: { paise: number; rupees: number; count: number };
    thisMonthRevenue: { paise: number; rupees: number; count: number };
    totalRevenue: { paise: number; rupees: number; count: number };
    pendingPayments: { paise: number; rupees: number; count: number };
    failedPayments: { paise: number; rupees: number; count: number };
    totalSales: { count: number; refundedCount: number; refundedPaise: number };
  };
  totals: {
    allTime: number;
    thisMonth: number;
    last30Days: number;
    packagesSold: number;
    online: number;
    manual: number;
    refunded: number;
    refundCount: number;
    pendingCount: number;
    pendingAmount: number;
    byTrack: { class: number; entrance: number };
  };
  byMonth: { month: string; label: string; amount: number; amountPaise: number; count: number }[];
  byPlan: { plan: string; category: string; count: number; amount: number; amountPaise: number }[];
  plans: { id: string; name: string; pricePaise: number }[];
  lastSync: {
    trigger: string;
    checked: number;
    updated: number;
    stillPending: number;
    failed: number;
    syncedAt: string | null;
  } | null;
}

export interface RevenueAnalyticsPoint {
  key: string;
  label: string;
  revenuePaise: number;
  revenueRupees: number;
  transactions: number;
  compareRevenuePaise?: number;
  compareRevenueRupees?: number;
  compareTransactions?: number;
}

export interface RevenueAnalytics {
  preset: AnalyticsPreset;
  granularity: AnalyticsGranularity;
  from: string;
  to: string;
  month: string | null;
  year: number;
  compareMonth: string | null;
  periodTotals: {
    revenuePaise: number;
    revenueRupees: number;
    transactions: number;
    avgOrderPaise: number;
  };
  compareTotals: {
    month: string;
    label: string;
    revenuePaise: number;
    revenueRupees: number;
    transactions: number;
  } | null;
  series: RevenueAnalyticsPoint[];
  availableYears: number[];
}

export interface PaymentRow {
  id: string;
  student: {
    id: string;
    code?: string;
    name: string;
    email: string;
    phone: string | null;
  };
  planId: string | null;
  purchasedPlan: string;
  planPricePaise: number;
  discountPaise: number;
  paymentAmountPaise: number;
  refundAmountPaise: number | null;
  currency: string;
  provider: "razorpay" | "manual";
  paymentMethod: string | null;
  paymentStatus: PaymentStatus;
  razorpayPaymentId: string | null;
  razorpayOrderId: string | null;
  razorpayRefundId: string | null;
  failureReason: string | null;
  paymentDate: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  lastSyncedAt: string | null;
  createdAt: string | null;
  subscriptionStatus: string | null;
  subscriptionStartDate: string | null;
  subscriptionExpiryDate: string | null;
  subscriptionsCount: number;
}

export interface PaymentsPageResult {
  data: PaymentRow[];
  meta: { page: number; perPage: number; total: number };
  studentSummary: {
    studentId: string;
    totalTransactions: number;
    successfulTransactions: number;
    pendingTransactions: number;
    failedTransactions: number;
    totalSpentPaise: number;
  } | null;
}

export interface PaymentDetailResult {
  payment: PaymentRow;
  subscriptions: {
    id: string;
    planName: string;
    status: string;
    amount: number;
    testCount: number | null;
    testsUsed: number;
    testsLeft: number | null;
    startsAt: string | null;
    endsAt: string | null;
  }[];
  events: {
    id: string;
    eventType: string;
    fromStatus: string | null;
    toStatus: string | null;
    source: string;
    message: string;
    actor: string | null;
    payload: Record<string, unknown> | null;
    createdAt: string | null;
  }[];
  webhooks: {
    id: string;
    eventId: string | null;
    eventType: string;
    signatureValid: boolean;
    status: string;
    errorMessage: string | null;
    razorpayOrderId: string | null;
    razorpayPaymentId: string | null;
    processedAt: string | null;
  }[];
}

export interface RazorpaySyncResult {
  trigger: string;
  enabled: boolean;
  checked: number;
  updated: number;
  stillPending: number;
  failedToSync: number;
  syncedAt: string;
}

export interface PaymentFilterQuery {
  status?: string;
  planId?: string;
  userId?: string;
  search?: string;
  date?: string;
  month?: string;
  year?: string;
  from?: string;
  to?: string;
  sortBy?: "date" | "amount" | "status";
  sortDir?: "asc" | "desc";
  page?: number;
  perPage?: number;
}

export const revenueService = {
  summary: (): Promise<RevenueSummary> => http.get("/admin/revenue"),

  analytics: (q: {
    preset?: AnalyticsPreset;
    granularity?: AnalyticsGranularity;
    month?: string;
    year?: number;
    from?: string;
    to?: string;
    compareMonth?: string;
  }): Promise<RevenueAnalytics> =>
    http.get("/admin/revenue/analytics", { query: q as Record<string, string | number | undefined> }),

  payments: (q: PaymentFilterQuery): Promise<PaymentsPageResult> =>
    http.get("/admin/revenue/payments", { query: q as Record<string, string | number | undefined> }),

  paymentDetail: (id: string): Promise<PaymentDetailResult> => http.get(`/admin/revenue/payments/${id}`),

  syncRazorpay: (): Promise<RazorpaySyncResult> => http.post("/admin/revenue/sync"),

  async exportReport(report: ExportReportType, format: "csv" | "excel", filters: PaymentFilterQuery): Promise<void> {
    const params = new URLSearchParams();
    params.set("report", report);
    params.set("format", format);
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== "all" && k !== "page" && k !== "perPage") {
        params.set(k, String(v));
      }
    });
    const res = await fetch(`${API_BASE_URL}/admin/revenue/export?${params.toString()}`, {
      headers: { Authorization: `Bearer ${tokenStore.get() ?? ""}` },
    });
    if (!res.ok) {
      throw new ApiError(res.status, { message: "Could not export revenue report.", code: "export_failed" });
    }
    const ext = format === "excel" ? "xls" : "csv";
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `skillsphere-${report}-${new Date().toISOString().slice(0, 10)}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
