<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Razorpay checkout for test packages (no SDK: the Orders REST API + HMAC signatures).
 *
 *  1. checkout(): a pending subscription + a Razorpay order for the package price.
 *  2. The browser opens Razorpay Checkout; on success it sends back order id, payment id and signature.
 *  3. confirm(): the signature is checked and the package is activated at once.
 *  The webhook (order.paid / payment.captured) activates it too, in case the browser closed early.
 */
class PaymentService
{
    public const PROVIDER = 'razorpay';

    public function __construct(private readonly SubscriptionService $subscriptions) {}

    public function enabled(): bool
    {
        return filled(config('services.razorpay.key_id')) && filled(config('services.razorpay.key_secret'));
    }

    /** @return array<string, mixed> */
    public function checkout(User $user, Plan $plan, ?string $couponCode = null): array
    {
        if (! $this->enabled()) {
            throw new ApiException(503, 'Online payment is not available yet. Send a request and we will activate it after payment.', 'payments_disabled');
        }

        $subscription = $this->subscriptions->request($user, $plan, $couponCode);
        // A coupon made it free: already active, nothing to pay.
        if ($subscription->status === Subscription::ACTIVE) {
            return ['free' => true, 'subscriptionId' => (string) $subscription->id];
        }

        $response = Http::withBasicAuth(config('services.razorpay.key_id'), config('services.razorpay.key_secret'))
            ->timeout(20)
            ->post('https://api.razorpay.com/v1/orders', [
                'amount' => $subscription->amount * 100, // paise (after any coupon)
                'currency' => 'INR',
                'receipt' => 'sub_'.$subscription->id,
                'notes' => ['subscription_id' => (string) $subscription->id, 'plan' => $plan->name],
            ]);

        if (! $response->successful()) {
            Log::error('Razorpay order failed', ['status' => $response->status(), 'body' => $response->json('error.description')]);
            // Don't leave a pending request behind for a payment that never started.
            $subscription->update(['status' => Subscription::CANCELLED, 'note' => 'Online payment could not start']);
            throw new ApiException(502, "Couldn't start the payment. Please try again.", 'payment_failed');
        }

        $subscription->forceFill(['payment_provider' => self::PROVIDER, 'payment_order_id' => $response->json('id')])->save();

        return [
            'subscriptionId' => (string) $subscription->id,
            'keyId' => config('services.razorpay.key_id'),
            'orderId' => $response->json('id'),
            'amount' => $subscription->amount * 100,
            'currency' => 'INR',
            'name' => config('app.name'),
            'description' => $plan->name.($plan->test_count ? " · {$plan->test_count} tests" : ''),
            'prefill' => ['name' => $user->name, 'email' => $user->email, 'contact' => $user->mobile],
        ];
    }

    /** Called by the browser after a successful payment. */
    public function confirm(User $user, string $orderId, string $paymentId, string $signature): Subscription
    {
        $expected = hash_hmac('sha256', $orderId.'|'.$paymentId, (string) config('services.razorpay.key_secret'));
        if (! hash_equals($expected, $signature)) {
            throw new ApiException(422, 'Payment could not be verified. If money was deducted, contact support with your payment id.', 'payment_unverified');
        }

        $subscription = Subscription::query()->where('payment_order_id', $orderId)->where('user_id', $user->id)->first();
        if (! $subscription) {
            throw new ApiException(404, 'Payment not found.', 'not_found');
        }

        return $this->markPaid($subscription, $paymentId);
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
            $subscription = Subscription::query()->where('payment_order_id', $payment['order_id'])->first();
            if ($subscription) {
                $this->markPaid($subscription, (string) $payment['id']);
            }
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
