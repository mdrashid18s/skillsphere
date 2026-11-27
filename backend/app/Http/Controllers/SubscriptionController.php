<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Services\Subscriptions\CouponService;
use App\Services\Subscriptions\PaymentService;
use App\Services\Subscriptions\SubscriptionService;
use Illuminate\Http\JsonResponse;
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

    /** POST /subscription/checkout { planId } — opens a Razorpay order. */
    public function checkout(Request $request): JsonResponse
    {
        $data = $request->validate(['planId' => ['required', 'integer', 'exists:plans,id'], 'coupon' => ['nullable', 'string', 'max:40']]);

        return $this->ok($this->payments->checkout($request->user(), Plan::query()->findOrFail($data['planId']), $data['coupon'] ?? null), 201);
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

    /** POST /payments/razorpay/webhook — server-to-server, signed with the webhook secret. */
    public function webhook(Request $request): JsonResponse
    {
        $ok = $this->payments->webhook($request->getContent(), $request->header('X-Razorpay-Signature'));

        return response()->json(['ok' => $ok], $ok ? 200 : 400);
    }

    /** @return array<string, mixed> */
    private function state(Request $request): array
    {
        return [
            ...$this->subscriptions->summary($request->user()),
            'onlinePayment' => $this->payments->enabled(),
            'plans' => $this->subscriptions->plans(),
        ];
    }
}
