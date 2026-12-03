<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Razorpay checkout for test packages (no SDK: the Orders REST API + HMAC signatures).
 *
 *  1. checkoutCart(): a pending subscription per package in the cart + one Razorpay order for the total.
 *  2. The browser opens Razorpay Checkout; on success it sends back order id, payment id and signature.
 *  3. confirm(): the signature is checked and every package of the order is activated at once.
 *  The webhook (order.paid / payment.captured) activates them too, in case the browser closed early.
 *  cancel(): the student closed Checkout or the payment failed, so the order's pending requests are closed
 *  (a payment that still arrives later activates them anyway).
 */
class PaymentService
{
    public const PROVIDER = 'razorpay';

    public function __construct(private readonly SubscriptionService $subscriptions, private readonly CartService $cart) {}

    public function enabled(): bool
    {
        return filled(config('services.razorpay.key_id')) && filled(config('services.razorpay.key_secret'));
    }

    /** @return array<string, mixed> */
    public function checkout(User $user, Plan $plan, ?string $couponCode = null): array
    {
        return $this->checkoutCart($user, [$plan->id], $couponCode);
    }

    /**
     * One payment for every package in the cart.
     *
     * @param  array<int, int|string>  $planIds
     * @return array<string, mixed>
     */
    public function checkoutCart(User $user, array $planIds, ?string $couponCode = null): array
    {
        if (! $this->enabled()) {
            throw new ApiException(503, 'Online payment is not available yet. Send a request and we will activate it after payment.', 'payments_disabled');
        }

        $plans = $this->cart->plans($user, $planIds);
        $applied = filled($couponCode) ? $this->cart->bestCoupon($user, $plans, (string) $couponCode) : null;

        // A pending request per package (the coupon on the package it helps most). A package the coupon
        // made free is active straight away.
        $subscriptions = $plans->map(fn (Plan $plan) => $this->subscriptions->request($user, $plan, $applied && $applied['plan']->id === $plan->id ? (string) $couponCode : null));
        $toPay = $subscriptions->filter(fn (Subscription $s) => $s->status === Subscription::PENDING)->values();
        $ids = $subscriptions->map(fn (Subscription $s) => (string) $s->id)->all();

        if ($toPay->isEmpty()) {
            return ['free' => true, 'subscriptionIds' => $ids, 'subscriptionId' => $ids[0]];
        }

        $amount = (int) $toPay->sum('amount');
        $names = $plans->pluck('name');
        $response = Http::withBasicAuth(config('services.razorpay.key_id'), config('services.razorpay.key_secret'))
            ->timeout(20)
            ->post('https://api.razorpay.com/v1/orders', [
                'amount' => $amount * 100, // paise (after any coupon)
                'currency' => 'INR',
                'receipt' => 'cart_'.$toPay->first()->id,
                'notes' => ['subscription_ids' => $toPay->pluck('id')->implode(','), 'packages' => $names->implode(', ')],
            ]);

        if (! $response->successful()) {
            Log::error('Razorpay order failed', ['status' => $response->status(), 'body' => $response->json('error.description')]);
            // Don't leave pending requests behind for a payment that never started.
            Subscription::query()->whereIn('id', $toPay->pluck('id'))->update(['status' => Subscription::CANCELLED, 'note' => 'Online payment could not start']);
            throw new ApiException(502, "Couldn't start the payment. Please try again.", 'payment_failed');
        }

        Subscription::query()->whereIn('id', $toPay->pluck('id'))->update(['payment_provider' => self::PROVIDER, 'payment_order_id' => $response->json('id')]);

        return [
            'subscriptionIds' => $ids,
            'subscriptionId' => $ids[0],
            'keyId' => config('services.razorpay.key_id'),
            'orderId' => $response->json('id'),
            'amount' => $amount * 100,
            'currency' => 'INR',
            'name' => config('app.name'),
            'description' => $names->count() === 1
                ? $names->first().($plans->first()->test_count ? " · {$plans->first()->test_count} tests" : '')
                : "{$names->count()} packages: ".$names->implode(', '),
            'prefill' => ['name' => $user->name, 'email' => $user->email, 'contact' => $user->mobile],
        ];
    }

    /**
     * Called by the browser after a successful payment: activates every package of the order.
     *
     * @return Collection<int, Subscription>
     */
    public function confirm(User $user, string $orderId, string $paymentId, string $signature): Collection
    {
        $expected = hash_hmac('sha256', $orderId.'|'.$paymentId, (string) config('services.razorpay.key_secret'));
        if (! hash_equals($expected, $signature)) {
            throw new ApiException(422, 'Payment could not be verified. If money was deducted, contact support with your payment id.', 'payment_unverified');
        }

        $subscriptions = Subscription::query()->where('payment_order_id', $orderId)->where('user_id', $user->id)->get();
        if ($subscriptions->isEmpty()) {
            throw new ApiException(404, 'Payment not found.', 'not_found');
        }

        return $subscriptions->map(fn (Subscription $s) => $this->markPaid($s, $paymentId));
    }

    /**
     * Settles the student's open online orders with Razorpay, so a request only stays "awaiting approval"
     * while a payment is really stuck:
     *  - a captured payment activates the packages (e.g. the browser closed before it could confirm);
     *  - an authorized payment (money held, not yet captured) is stuck: its id is kept and it stays pending;
     *  - failed payments, or no payment a couple of minutes after the order, close the requests.
     * Razorpay being unreachable leaves everything as it is.
     */
    public function reconcile(User $user): void
    {
        if (! $this->enabled()) {
            return;
        }

        $orders = Subscription::query()->where('user_id', $user->id)->where('status', Subscription::PENDING)
            ->where('payment_provider', self::PROVIDER)->whereNotNull('payment_order_id')->whereNull('paid_at')
            ->get()->groupBy('payment_order_id');

        foreach ($orders as $orderId => $subscriptions) {
            try {
                $response = Http::withBasicAuth(config('services.razorpay.key_id'), config('services.razorpay.key_secret'))
                    ->timeout(8)->get("https://api.razorpay.com/v1/orders/{$orderId}/payments");
            } catch (\Throwable) {
                continue;
            }
            if (! $response->successful()) {
                continue;
            }

            $payments = collect($response->json('items') ?? []);
            $captured = $payments->firstWhere('status', 'captured');
            if ($captured) {
                $subscriptions->each(fn (Subscription $s) => $this->markPaid($s, (string) $captured['id']));

                continue;
            }
            $authorized = $payments->firstWhere('status', 'authorized');
            if ($authorized) {
                Subscription::query()->whereIn('id', $subscriptions->pluck('id'))->update(['payment_id' => (string) $authorized['id']]);

                continue;
            }
            if ($payments->isNotEmpty() || $subscriptions->first()->created_at->lt(now()->subMinutes(2))) {
                $this->cancel($user, (string) $orderId, $payments->isNotEmpty() ? 'Payment failed' : 'Payment not started');
            }
        }
    }

    /** The student closed Checkout or the payment failed: close the order's unpaid requests. */
    public function cancel(User $user, string $orderId, ?string $reason = null): void
    {
        Subscription::query()->where('payment_order_id', $orderId)->where('user_id', $user->id)
            ->where('status', Subscription::PENDING)->whereNull('paid_at')->whereNull('payment_id')
            ->update(['status' => Subscription::CANCELLED, 'note' => mb_substr('Payment not completed'.($reason ? ": {$reason}" : ''), 0, 250)]);
    }

    /** Razorpay webhook. Returns false when the signature is wrong. */
    public function webhook(string $payload, ?string $signature): bool
    {
        $secret = (string) config('services.razorpay.webhook_secret');
        if ($secret === '' || ! $signature || ! hash_equals(hash_hmac('sha256', $payload, $secret), $signature)) {
            return false;
        }

        $event = json_decode($payload, true);

        // Refunds made in the Razorpay dashboard close the package here too.
        if (in_array($event['event'] ?? '', ['refund.processed', 'payment.refunded'], true)) {
            $refund = $event['payload']['refund']['entity'] ?? null;
            $paymentId = $refund['payment_id'] ?? ($event['payload']['payment']['entity']['id'] ?? null);
            $subscription = $paymentId ? Subscription::query()->where('payment_id', $paymentId)->first() : null;
            if ($subscription) {
                $this->subscriptions->refund($subscription, isset($refund['amount']) ? intdiv((int) $refund['amount'], 100) : null, $refund['id'] ?? null, 'Refunded in Razorpay');
            }

            return true;
        }
        $payment = $event['payload']['payment']['entity'] ?? null;
        if (in_array($event['event'] ?? '', ['order.paid', 'payment.captured'], true) && ! empty($payment['order_id'])) {
            Subscription::query()->where('payment_order_id', $payment['order_id'])->get()
                ->each(fn (Subscription $s) => $this->markPaid($s, (string) $payment['id']));
        }

        return true;
    }

    /** Activates the package once (safe to call again from the webhook). */
    private function markPaid(Subscription $subscription, string $paymentId): Subscription
    {
        return DB::transaction(function () use ($subscription, $paymentId) {
            $subscription = Subscription::query()->lockForUpdate()->findOrFail($subscription->id);
            if ($subscription->paid_at) {
                return $subscription;
            }
            $subscription->forceFill(['payment_id' => $paymentId, 'paid_at' => now()])->save();

            // A request the student replaced is still honoured once it is paid.
            if (in_array($subscription->status, [Subscription::PENDING, Subscription::CANCELLED], true)) {
                $this->subscriptions->activatePaid($subscription);
            }

            return $subscription->fresh();
        });
    }
}
