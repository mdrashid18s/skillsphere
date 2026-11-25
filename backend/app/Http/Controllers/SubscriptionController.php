<?php

namespace App\Http\Controllers;

use App\Models\Plan;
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
        return $this->ok($this->state($request));
    }

    /** POST /subscription/requests { planId } — manual flow: the super admin approves after payment. */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['planId' => ['required', 'integer', 'exists:plans,id']]);
        $this->subscriptions->request($request->user(), Plan::query()->findOrFail($data['planId']));

        return $this->ok($this->state($request), 201);
    }

    /** POST /subscription/checkout { planId } — opens a Razorpay order. */
    public function checkout(Request $request): JsonResponse
    {
        $data = $request->validate(['planId' => ['required', 'integer', 'exists:plans,id']]);

        return $this->ok($this->payments->checkout($request->user(), Plan::query()->findOrFail($data['planId'])), 201);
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
