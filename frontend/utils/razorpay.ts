import type { CheckoutOrder } from "@/types/subscription";

interface RazorpaySuccess {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  close(): void;
  on(event: "payment.failed", cb: (r: { error: { description?: string; metadata?: { payment_id?: string } } }) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

/** Loads Razorpay Checkout once. */
function loadCheckout(): Promise<void> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Couldn't load the payment window. Check your connection."));
    };
    document.body.appendChild(s);
  });
  return loading;
}

/** A failed payment, with Razorpay's reason and payment id (for support). */
export class PaymentFailedError extends Error {
  constructor(
    message: string,
    public readonly paymentId?: string,
  ) {
    super(message);
  }
}

/**
 * Opens Razorpay Checkout for an order. Resolves with the signed result after a successful payment,
 * null if the student closed the window; rejects with PaymentFailedError if the payment failed.
 * With a callback address (RAZORPAY_CALLBACK_URL on the API) Razorpay instead takes the student through
 * the API to the return / cancel page, and this never settles (the page is left).
 */
export async function payWithRazorpay(order: CheckoutOrder): Promise<{ orderId: string; paymentId: string; signature: string } | null> {
  await loadCheckout();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: order.name,
      description: order.description,
      prefill: { name: order.prefill.name, email: order.prefill.email, contact: order.prefill.contact ?? undefined },
      theme: { color: "#1C2541" },
      ...(order.callbackUrl ? { callback_url: order.callbackUrl, redirect: true } : {}),
      handler: (r: RazorpaySuccess) => resolve({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) },
    });
    // Razorpay lets the student retry inside its window after a failure; the first failure ends this
    // checkout so the site can show its own result screen.
    let settled = false;
    rzp.on("payment.failed", (r) => {
      if (settled) return;
      settled = true;
      try {
        rzp.close();
      } catch {
        /* already closed */
      }
      reject(new PaymentFailedError(r.error?.description ?? "Payment failed.", r.error?.metadata?.payment_id));
    });
    rzp.open();
  });
}
