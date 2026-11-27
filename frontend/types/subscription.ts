export type PlanCategory = "class" | "entrance";

/** Mirrors backend App\Models\Plan::toApi(): a test package for one exam or class — ₹price for testCount tests + features (notes…). */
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
  /** What else is included, e.g. "Chapter-wise notes". */
  features: string[];
  /** Optional validity; null = valid until the tests are used. */
  durationDays: number | null;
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
  status: SubscriptionStatus;
  startsAt: string | null;
  endsAt: string | null;
  note: string | null;
  /** Bought with online payment (Razorpay). */
  paidOnline?: boolean;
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
export interface CheckoutOrder {
  subscriptionId: string;
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string | null };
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
  student: { id: string; name: string | null; email: string | null; mobile: string | null };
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

export interface PlanInput {
  category: PlanCategory;
  classId: string | null;
  examId: string | null;
  name: string;
  description: string | null;
  price: number;
  /** Tests included; null = unlimited. */
  testCount: number | null;
  /** What else is included, e.g. "Chapter-wise notes". */
  features: string[];
  /** Optional validity; null = valid until the tests are used. */
  durationDays: number | null;
  isActive: boolean;
}
