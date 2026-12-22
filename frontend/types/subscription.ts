export type PlanCategory = "class" | "entrance";

/** Mirrors backend App\Models\Plan::toApi(): a test package for one exam or class — ₹price for testCount tests + features (solutions, analysis …). */
export interface Plan {
  id: string;
  category: PlanCategory;
  classId: string | null;
  classLevel: number | null;
  examId: string | null;
  /** Full exam/class name, e.g. "NEET UG" or "Class 8". */
  scopeName: string | null;
  name: string;
  description: string | null;
  price: number;
  /** Tests included; null = unlimited. */
  testCount: number | null;
  /** What else is included, e.g. "Detailed solutions & result analysis". */
  features: string[];
  /** Optional validity; null = valid until the tests are used. */
  durationDays: number | null;
  includesPyq?: boolean;
  isActive: boolean;
}

export type SubscriptionStatus = "pending" | "active" | "used_up" | "expired" | "rejected" | "cancelled" | "refunded";

/** Mirrors backend App\Models\Subscription::toApi(). */
export interface Subscription {
  id: string;
  planId: string | null;
  planName: string;
  category: PlanCategory;
  classId: string | null;
  examId: string | null;
  amount: number;
  testCount: number | null;
  testsUsed: number;
  /** null = unlimited. */
  testsLeft: number | null;
  features: string[];
  durationDays: number | null;
  includesPyq?: boolean;
  status: SubscriptionStatus;
  startsAt: string | null;
  endsAt: string | null;
  note: string | null;
  /** Bought with online payment (Razorpay). */
  paidOnline?: boolean;
  /** Pending only: "payment" = an online payment is stuck waiting for confirmation; "approval" = a manual request. */
  awaiting?: "payment" | "approval" | null;
  /** Price before the coupon, and the coupon used. */
  listPrice?: number | null;
  couponCode?: string | null;
  /** Money returned: the package is closed. */
  refundedAt?: string | null;
  refundAmount?: number | null;
  paymentId?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

/** POST /subscription/checkout → data for Razorpay Checkout. */
/** GET /subscription/receipts/{id} — one payment's receipt (packages paid together share it). */
export interface Receipt {
  id: string;
  number: string;
  issuedAt: string | null;
  method: string;
  paymentId: string | null;
  orderId: string | null;
  items: { subscriptionId: string; name: string; course: string | null; tests: number | null; durationDays: number | null; listPrice: number; discount: number; amount: number; couponCode: string | null }[];
  subtotal: number;
  discount: number;
  total: number;
  refunded: number | null;
  status: "paid" | "refunded" | "partly_refunded";
  /** Only on the full receipt. */
  customer?: { name: string; email: string; mobile: string | null };
  seller?: { name: string; email: string | null; phone: string | null; address: string | null };
}

/** POST /subscription/cart — the cart priced; the coupon applies to one package (the one it helps most). */
export interface CartQuote {
  items: { planId: string; name: string; listPrice: number; discount: number; finalPrice: number }[];
  subtotal: number;
  discount: number;
  total: number;
  coupon: { code: string; description: string | null; planId: string } | null;
}

export interface CheckoutOrder {
  subscriptionId: string;
  subscriptionIds?: string[];
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string | null };
  /** The page after a successful payment (PAYMENT_RETURN_URL on the API, on this site's address). */
  returnUrl?: string;
  /** The page after a failed or abandoned payment (PAYMENT_CANCEL_URL). */
  cancelUrl?: string;
  /** Set (RAZORPAY_CALLBACK_URL): Razorpay redirects through the API instead of answering this page. */
  callbackUrl?: string | null;
}

/**
 * GET /subscription. The free tests cover ONE track — class or entrance — whichever the student's
 * first test was (freeTrack is null until then). The other track needs a plan.
 */
export interface AccessSummary {
  freeTestLimit: number;
  freeTrack: PlanCategory | null;
  freeUsed: number;
  freeRemaining: number;
  classFreeUsed?: number;
  classFreeRemaining?: number;
  entranceFreeUsed?: number;
  entranceFreeRemaining?: number;
  active: Subscription[];
  pending: Subscription[];
  plans: Plan[];
  /** Razorpay keys are set: packages can be bought online (otherwise request + admin approval). */
  onlinePayment?: boolean;
}

export interface AdminSubscription extends Subscription {
  student: { id: string; code?: string; name: string | null; email: string | null; mobile: string | null };
}

export interface AdminSubscriptions {
  subscriptions: AdminSubscription[];
  stats: { pending: number; active: number; revenue: number };
  freeTestLimit: number;
}

export interface PlanMeta {
  freeTestLimit: number;
  featurePresets: string[];
  testRules: {
    totalQuestions: number;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeMarks: number;
  };
  defaultConfig: {
    freeTestLimit: number;
    testRules: Record<string, unknown>;
  };
}

/** GET /admin/plans/reset-preview: what resetting the plans to the defaults would change. */
export interface PlanResetPreview {
  /** Nothing would change: every plan already matches the default. */
  isDefault: boolean;
  changed: Array<{ id: string; name: string; category: PlanCategory; priceFrom: number; priceTo: number; otherChanges: string[] }>;
  /** Default plans that are missing and would be added. */
  added: Array<{ name: string; price: number }>;
  /** Extra (non-default) plans that would be removed. */
  removed: Array<{ name: string; price: number }>;
}

export interface PlanInput {
  category: PlanCategory;
  classId: string | null;
  examId: string | null;
  name: string;
  description: string | null;
  price: number;
  /** Tests included; null = unlimited. */
  testCount: number | null;
  /** What else is included, e.g. "Detailed solutions & result analysis". */
  features: string[];
  /** Optional validity; null = valid until the tests are used. */
  durationDays: number | null;
  includesPyq?: boolean;
  isActive: boolean;
}
