<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Services\Subscriptions\CartService;
use App\Services\Subscriptions\CouponService;
use App\Services\Subscriptions\PaymentService;
use App\Services\Subscriptions\ReceiptService;
use App\Services\Subscriptions\SubscriptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/** Student side: free-test allowance, plans, package requests and online payment. */
class SubscriptionController extends Controller
{
    public function __construct(private readonly SubscriptionService $subscriptions, private readonly PaymentService $payments) {}

    /** GET /plans — public, for the pricing section of the landing page. */
    public function plans(): JsonResponse
    {
        return $this->ok([
            'freeTestLimit' => $this->subscriptions->freeTestLimit(),
            'onlinePayment' => $this->payments->enabled(),
            'plans' => $this->subscriptions->plans(),
        ]);
    }

    /** GET /subscription */
    public function show(Request $request): JsonResponse
    {
        $track = $request->query('track');
        if (! in_array($track, ['class', 'entrance'], true)) {
            $track = null;
        }
        // Settle open online orders first, so only a really stuck payment shows as awaiting approval.
        $this->payments->reconcile($request->user());

        return $this->ok([
            ...$this->subscriptions->summary($request->user(), $track),
            'onlinePayment' => $this->payments->enabled(),
            'plans' => $this->subscriptions->plans(),
        ]);
    }

    /** POST /subscription/requests { planId } — manual flow: the super admin approves after payment. */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['planId' => ['required', 'integer', 'exists:plans,id'], 'coupon' => ['nullable', 'string', 'max:40']]);
        $this->subscriptions->request($request->user(), Plan::query()->findOrFail($data['planId']), $data['coupon'] ?? null);

        return $this->ok($this->state($request), 201);
    }

    /** POST /subscription/checkout { planIds[] | planId, coupon? } — one Razorpay order for the cart. */
    public function checkout(Request $request): JsonResponse
    {
        $data = $request->validate([
            'planIds' => ['required_without:planId', 'array', 'min:1', 'max:10'],
            'planIds.*' => ['integer', 'exists:plans,id'],
            'planId' => ['required_without:planIds', 'integer', 'exists:plans,id'],
            'coupon' => ['nullable', 'string', 'max:40'],
        ]);

        return $this->ok($this->payments->checkoutCart($request->user(), $data['planIds'] ?? [$data['planId']], $data['coupon'] ?? null), 201);
    }

    /** POST /subscription/cart { planIds[], coupon? } — the cart priced (coupon on the package it helps most). */
    public function cart(Request $request, CartService $cart): JsonResponse
    {
        $data = $request->validate([
            'planIds' => ['required', 'array', 'min:1', 'max:10'],
            'planIds.*' => ['integer', 'exists:plans,id'],
            'coupon' => ['nullable', 'string', 'max:40'],
        ]);

        return $this->ok($cart->quote($request->user(), $data['planIds'], $data['coupon'] ?? null));
    }

    /** POST /subscription/checkout/cancel { orderId, reason? } — Checkout closed or the payment failed. */
    public function cancelCheckout(Request $request): JsonResponse
    {
        $data = $request->validate(['orderId' => ['required', 'string', 'max:64'], 'reason' => ['nullable', 'string', 'max:200']]);
        $this->payments->cancel($request->user(), $data['orderId'], $data['reason'] ?? null);

        return $this->ok($this->state($request));
    }

    /** POST /subscription/coupon { planId, code } — price after the coupon, before buying. */
    public function coupon(Request $request, CouponService $coupons): JsonResponse
    {
        $data = $request->validate(['planId' => ['required', 'integer', 'exists:plans,id'], 'code' => ['required', 'string', 'max:40']]);
        $q = $coupons->quote($data['code'], Plan::query()->findOrFail($data['planId']), $request->user());

        return $this->ok(['code' => $q['coupon']->code, 'description' => $q['coupon']->description, 'listPrice' => $q['listPrice'], 'discount' => $q['discount'], 'finalPrice' => $q['finalPrice']]);
    }

    /** POST /subscription/checkout/verify { orderId, paymentId, signature } — activates the package. */
    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'orderId' => ['required', 'string', 'max:64'],
            'paymentId' => ['required', 'string', 'max:64'],
            'signature' => ['required', 'string', 'max:128'],
        ]);
        $this->payments->confirm($request->user(), $data['orderId'], $data['paymentId'], $data['signature']);

        return $this->ok($this->state($request));
    }

    /** GET /subscription/receipts — the student's receipts, newest first. */
    public function receipts(Request $request, ReceiptService $receipts): JsonResponse
    {
        return $this->ok($receipts->list($request->user()));
    }

    /** GET /subscription/receipts/{subscription} — the receipt that includes this package. */
    public function receipt(Request $request, ReceiptService $receipts, int $subscription): JsonResponse
    {
        return $this->ok($receipts->show($request->user(), $subscription));
    }

    /** POST /payments/razorpay/webhook — server-to-server, signed with the webhook secret. */
    public function webhook(Request $request): JsonResponse
    {
        $ok = $this->payments->webhook(
            $request->getContent(),
            $request->header('X-Razorpay-Signature'),
            $request->header('X-Razorpay-Event-Id'),
        );

        return response()->json(['ok' => $ok], $ok ? 200 : 400);
    }

    /**
     * POST /payments/razorpay/callback — Razorpay's redirect after Checkout (only when RAZORPAY_CALLBACK_URL
     * is set): checks the signed result and sends the student back to the website (PAYMENT_RETURN_URL or
     * PAYMENT_CANCEL_URL). No sign-in: the signature proves the payment.
     */
    public function callback(Request $request): RedirectResponse
    {
        return redirect()->away($this->payments->callback($request->all()), 303);
    }

    /** @return array<string, mixed> */
    private function state(Request $request): array
    {
        $this->payments->reconcile($request->user());

        return [
            ...$this->subscriptions->summary($request->user()),
            'onlinePayment' => $this->payments->enabled(),
            'plans' => $this->subscriptions->plans(),
        ];
    }
}
