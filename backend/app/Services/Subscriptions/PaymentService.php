<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Plan;
use App\Models\RazorpayWebhookEvent;
use App\Models\Subscription;
use App\Models\User;
use App\Support\IdCipher;
use App\Support\PaymentUrls;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Razorpay checkout, verified activation, payment ledger recording, failure/cancellation tracking,
 * and idempotent webhook processing. All monetary values in `payments` use integer paise.
 */
class PaymentService
{
    public const PROVIDER = 'razorpay';

    public function __construct(private readonly SubscriptionService $subscriptions, private readonly CartService $cart) {}

    /** An address of Razorpay's API ("orders" → https://api.razorpay.com/v1/orders); the base is in config/services.php. */
    public function api(string $path): string
    {
        return rtrim((string) config('services.razorpay.api_url', 'https://api.razorpay.com/v1'), '/').'/'.ltrim($path, '/');
    }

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
     * One payment for every package in the cart. Creates a pending `Payment` record (integer paise)
     * linked to the pending `Subscription` items. Never activates subscriptions until verified.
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

        $subscriptions = $plans->map(fn (Plan $plan) => $this->subscriptions->request($user, $plan, $applied && $applied['plan']->id === $plan->id ? (string) $couponCode : null));
        $toPay = $subscriptions->filter(fn (Subscription $s) => $s->status === Subscription::PENDING)->values();
        $ids = $subscriptions->map(fn (Subscription $s) => (string) $s->id)->all();

        if ($toPay->isEmpty()) {
            return ['free' => true, 'subscriptionIds' => $ids, 'subscriptionId' => $ids[0]];
        }

        $amount = (int) $toPay->sum('amount');
        $listRupees = (int) $toPay->sum(fn (Subscription $s) => (int) ($s->list_price ?? $s->amount));
        $amountPaise = $amount * 100;
        $listPaise = $listRupees * 100;
        $names = $plans->pluck('name');

        $response = Http::withBasicAuth((string) config('services.razorpay.key_id'), (string) config('services.razorpay.key_secret'))
            ->timeout(20)
            ->post($this->api('orders'), [
                'amount' => $amountPaise,
                'currency' => 'INR',
                'receipt' => 'cart_'.$toPay->first()->id,
                'notes' => ['subscription_ids' => $toPay->pluck('id')->implode(','), 'packages' => $names->implode(', ')],
            ]);

        if (! $response->successful()) {
            Log::error('Razorpay order failed', ['status' => $response->status(), 'body' => $response->json('error.description')]);
            $failedPayment = Payment::query()->create([
                'user_id' => $user->id,
                'plan_id' => $toPay->first()->plan_id,
                'subscription_id' => $toPay->first()->id,
                'plan_name' => $toPay->pluck('plan_name')->unique()->implode(' + '),
                'provider' => self::PROVIDER,
                'plan_price_paise' => $listPaise,
                'discount_paise' => max(0, $listPaise - $amountPaise),
                'amount_paise' => $amountPaise,
                'currency' => 'INR',
                'status' => Payment::STATUS_FAILED,
                'failure_reason' => (string) ($response->json('error.description') ?? 'Razorpay order creation failed'),
            ]);
            $this->logEvent($failedPayment, 'order.create_failed', null, Payment::STATUS_FAILED, 'system', 'Razorpay order creation failed', ['httpStatus' => $response->status()]);
            Subscription::query()->whereIn('id', $toPay->pluck('id'))->update([
                'status' => Subscription::CANCELLED,
                'note' => 'Online payment could not start',
                'payment_record_id' => $failedPayment->id,
            ]);
            throw new ApiException(502, "Couldn't start the payment. Please try again.", 'payment_failed');
        }

        $orderId = (string) $response->json('id');
        $urls = PaymentUrls::forCurrentRequest();
        $payment = DB::transaction(function () use ($user, $toPay, $listPaise, $amountPaise, $orderId, $urls) {
            $p = Payment::query()->create([
                'user_id' => $user->id,
                'plan_id' => $toPay->first()->plan_id,
                'subscription_id' => $toPay->first()->id,
                'plan_name' => $toPay->pluck('plan_name')->unique()->implode(' + '),
                'provider' => self::PROVIDER,
                'plan_price_paise' => $listPaise,
                'discount_paise' => max(0, $listPaise - $amountPaise),
                'amount_paise' => $amountPaise,
                'currency' => 'INR',
                'status' => Payment::STATUS_PENDING,
                'razorpay_order_id' => $orderId,
                // The pages to come back to (the website address it was started on), for the redirect flow.
                'metadata' => ['subscription_ids' => $toPay->pluck('id')->all(), 'return_url' => $urls['return'], 'cancel_url' => $urls['cancel']],
            ]);

            Subscription::query()->whereIn('id', $toPay->pluck('id'))->update([
                'payment_provider' => self::PROVIDER,
                'payment_order_id' => $orderId,
                'payment_record_id' => $p->id,
            ]);

            $this->logEvent($p, 'payment.created', null, Payment::STATUS_PENDING, 'system', "Razorpay order {$orderId} created awaiting payment");

            return $p;
        });

        return [
            'paymentRecordId' => (string) $payment->id,
            'subscriptionIds' => $ids,
            'subscriptionId' => $ids[0],
            'keyId' => config('services.razorpay.key_id'),
            'orderId' => $orderId,
            'amount' => $amountPaise,
            'currency' => 'INR',
            'name' => config('app.name'),
            'description' => $names->count() === 1
                ? $names->first().($plans->first()->test_count ? " · {$plans->first()->test_count} tests" : '')
                : "{$names->count()} packages: ".$names->implode(', '),
            'prefill' => ['name' => $user->name, 'email' => $user->email, 'contact' => $user->mobile],
            // From the .env (App\Support\PaymentUrls): the pages after paying, and Razorpay's redirect
            // address when that flow is switched on (null = Checkout hands the result to the page).
            'returnUrl' => $urls['return'],
            'cancelUrl' => $urls['cancel'],
            'callbackUrl' => $urls['callback'],
        ];
    }

    /**
     * Razorpay's redirect after Checkout (POST to RAZORPAY_CALLBACK_URL, when set). The result is checked
     * with the same signature as the page's own confirmation; the student comes back to the return page
     * with the receipt, or to the cancel page with the reason.
     *
     * @param  array<string, mixed>  $input  the posted razorpay_order_id / razorpay_payment_id / razorpay_signature, or error[…]
     */
    public function callback(array $input): string
    {
        $orderId = (string) ($input['razorpay_order_id'] ?? '');
        $paymentId = (string) ($input['razorpay_payment_id'] ?? '');
        $signature = (string) ($input['razorpay_signature'] ?? '');
        $error = is_array($input['error'] ?? null) ? $input['error'] : null;
        if ($error !== null && $orderId === '') {
            $meta = json_decode((string) ($error['metadata'] ?? ''), true) ?: [];
            $orderId = (string) ($meta['order_id'] ?? '');
            $paymentId = (string) ($meta['payment_id'] ?? '');
        }

        $payment = $orderId !== '' ? Payment::query()->where('razorpay_order_id', $orderId)->first() : null;
        $return = (string) ($payment?->metadata['return_url'] ?? config('services.razorpay.return_url'));
        $cancel = (string) ($payment?->metadata['cancel_url'] ?? config('services.razorpay.cancel_url'));
        $failed = fn (string $reason) => PaymentUrls::withQuery($cancel, ['payment' => 'failed', 'reason' => mb_substr($reason, 0, 200), 'paymentId' => $paymentId ?: null]);

        if (! $payment) {
            return $failed('Payment not found.');
        }
        if ($signature === '') {
            $reason = (string) ($error['description'] ?? 'The payment could not be completed.');
            $this->markFailedByOrder($orderId, $paymentId, $reason, 'callback');

            return $failed($reason);
        }
        $expected = hash_hmac('sha256', $orderId.'|'.$paymentId, (string) config('services.razorpay.key_secret'));
        if ($paymentId === '' || ! hash_equals($expected, $signature)) {
            return $failed('Payment could not be verified. If money was deducted, contact support with your payment id.');
        }

        $first = $this->markPaidByOrder($orderId, $paymentId, 'callback', $signature)->sortBy('id')->first();
        $receipt = $first ? (IdCipher::enabled() ? IdCipher::encode((int) $first->id) : (string) $first->id) : null;

        return PaymentUrls::withQuery($return, ['receipt' => $receipt]);
    }

    /**
     * Called after Razorpay Checkout callback: verifies HMAC signature server-side before activating.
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

        return $this->markPaidByOrder($orderId, $paymentId, 'client', $signature);
    }

    /**
     * Settles the student's open online orders with Razorpay when viewing subscription status.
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
                $response = Http::withBasicAuth((string) config('services.razorpay.key_id'), (string) config('services.razorpay.key_secret'))
                    ->timeout(8)->get($this->api("orders/{$orderId}/payments"));
            } catch (\Throwable) {
                continue;
            }
            if (! $response->successful()) {
                continue;
            }

            $payments = collect($response->json('items') ?? []);
            $captured = $payments->firstWhere('status', 'captured');
            if ($captured) {
                $this->markPaidByOrder((string) $orderId, (string) $captured['id'], 'client', null, $captured['method'] ?? null);

                continue;
            }
            $authorized = $payments->firstWhere('status', 'authorized');
            if ($authorized) {
                Subscription::query()->whereIn('id', $subscriptions->pluck('id'))->update(['payment_id' => (string) $authorized['id']]);
                if ($p = Payment::query()->where('razorpay_order_id', $orderId)->first()) {
                    $this->markAuthorized($p, (string) $authorized['id'], $authorized['method'] ?? null, 'client');
                }

                continue;
            }
            if ($payments->isNotEmpty() || $subscriptions->first()->created_at->lt(now()->subMinutes(2))) {
                $failedItem = $payments->firstWhere('status', 'failed');
                if ($failedItem) {
                    $this->markFailedByOrder(
                        (string) $orderId,
                        (string) ($failedItem['id'] ?? ''),
                        (string) ($failedItem['error_description'] ?? 'Payment failed'),
                        'client',
                    );
                } else {
                    $this->cancel($user, (string) $orderId, $payments->isNotEmpty() ? 'Payment failed' : 'Payment not started');
                }
            }
        }
    }

    /** The student closed Checkout or abandoned the order: marks unpaid pending transactions as cancelled. */
    public function cancel(User $user, string $orderId, ?string $reason = null): void
    {
        DB::transaction(function () use ($user, $orderId, $reason) {
            Subscription::query()->where('payment_order_id', $orderId)->where('user_id', $user->id)
                ->where('status', Subscription::PENDING)->whereNull('paid_at')->whereNull('payment_id')
                ->update(['status' => Subscription::CANCELLED, 'note' => mb_substr('Payment not completed'.($reason ? ": {$reason}" : ''), 0, 250)]);

            if ($payment = Payment::query()->where('razorpay_order_id', $orderId)->where('user_id', $user->id)->lockForUpdate()->first()) {
                if ($payment->status === Payment::STATUS_PENDING && ! $payment->paid_at && ! $payment->razorpay_payment_id) {
                    $payment->update([
                        'status' => Payment::STATUS_CANCELLED,
                        'failure_reason' => mb_substr($reason ?: 'Checkout cancelled by student', 0, 250),
                        'last_synced_at' => now(),
                    ]);
                    $this->logEvent($payment, 'payment.cancelled', Payment::STATUS_PENDING, Payment::STATUS_CANCELLED, 'client', $reason ?: 'Checkout cancelled before payment');
                }
            }
        });
    }

    /**
     * Secure, idempotent Razorpay webhook handler.
     * Supports: payment.captured, order.paid, payment.failed, refund.processed, payment.refunded.
     * Returns false when signature verification fails.
     */
    public function webhook(string $payload, ?string $signature, ?string $headerEventId = null): bool
    {
        $secret = (string) config('services.razorpay.webhook_secret');
        $decoded = json_decode($payload, true) ?: [];
        $eventType = (string) ($decoded['event'] ?? 'unknown');
        $payloadHash = hash('sha256', $payload);
        $eventId = $headerEventId ?: ($decoded['event_id'] ?? $decoded['id'] ?? null);

        $paymentEntity = $decoded['payload']['payment']['entity'] ?? null;
        $refundEntity = $decoded['payload']['refund']['entity'] ?? null;
        $orderEntity = $decoded['payload']['order']['entity'] ?? null;
        $orderId = $paymentEntity['order_id'] ?? $orderEntity['id'] ?? null;
        $paymentId = $refundEntity['payment_id'] ?? $paymentEntity['id'] ?? null;

        $sigValid = $secret !== '' && $signature !== null && hash_equals(hash_hmac('sha256', $payload, $secret), $signature);
        if (! $sigValid) {
            RazorpayWebhookEvent::query()->create([
                'event_id' => $eventId ? 'invalid:'.$eventId.':'.uniqid() : null,
                'payload_hash' => $payloadHash,
                'event_type' => $eventType,
                'razorpay_order_id' => $orderId,
                'razorpay_payment_id' => $paymentId,
                'signature_valid' => false,
                'status' => 'failed',
                'error_message' => 'Invalid Razorpay webhook signature.',
                'payload' => $decoded,
                'processed_at' => now(),
            ]);

            return false;
        }

        // Strict idempotency protection for duplicate webhook deliveries.
        if ($eventId && RazorpayWebhookEvent::query()->where('event_id', $eventId)->where('status', 'processed')->exists()) {
            return true;
        }
        if (! $eventId && RazorpayWebhookEvent::query()->where('payload_hash', $payloadHash)->where('status', 'processed')->exists()) {
            return true;
        }

        $logRow = RazorpayWebhookEvent::query()->create([
            'event_id' => $eventId,
            'payload_hash' => $payloadHash,
            'event_type' => $eventType,
            'razorpay_order_id' => $orderId,
            'razorpay_payment_id' => $paymentId,
            'signature_valid' => true,
            'status' => 'processed',
            'payload' => $decoded,
            'processed_at' => now(),
        ]);

        try {
            if (in_array($eventType, ['refund.processed', 'payment.refunded'], true)) {
                $amountPaise = isset($refundEntity['amount']) ? (int) $refundEntity['amount'] : null;
                $refundId = isset($refundEntity['id']) ? (string) $refundEntity['id'] : null;
                if ($paymentId) {
                    $this->markRefundedByPaymentId((string) $paymentId, $amountPaise, $refundId, 'Refunded in Razorpay', 'webhook');
                }

                return true;
            }

            if ($eventType === 'payment.failed') {
                $reason = (string) ($paymentEntity['error_description'] ?? $paymentEntity['error_reason'] ?? 'Payment failed on Razorpay');
                if ($orderId) {
                    $this->markFailedByOrder((string) $orderId, (string) ($paymentId ?? ''), $reason, 'webhook');
                }

                return true;
            }

            if (in_array($eventType, ['order.paid', 'payment.captured'], true)) {
                if (! $orderId && $paymentId) {
                    $orderId = Payment::query()->where('razorpay_payment_id', $paymentId)->value('razorpay_order_id')
                        ?? Subscription::query()->where('payment_id', $paymentId)->value('payment_order_id');
                }
                if ($orderId && $paymentId) {
                    $this->markPaidByOrder((string) $orderId, (string) $paymentId, 'webhook', null, $paymentEntity['method'] ?? null);
                } else {
                    $logRow->update(['status' => 'ignored', 'error_message' => 'Missing order_id or payment_id in webhook payload.']);
                }

                return true;
            }

            $logRow->update(['status' => 'ignored', 'error_message' => "Unhandled event type {$eventType}."]);

            return true;
        } catch (\Throwable $e) {
            Log::error('Razorpay webhook processing failed', ['event_type' => $eventType, 'error' => $e->getMessage()]);
            $logRow->update(['status' => 'failed', 'error_message' => $e->getMessage()]);

            return true;
        }
    }

    /**
     * Marks an order paid idempotently inside a transaction, updates `Payment` and activates linked subscriptions.
     *
     * @return Collection<int, Subscription>
     */
    public function markPaidByOrder(
        string $orderId,
        string $paymentId,
        string $source = 'system',
        ?string $signature = null,
        ?string $method = null,
        ?int $actorId = null,
    ): Collection {
        return DB::transaction(function () use ($orderId, $paymentId, $source, $signature, $method, $actorId) {
            $payment = Payment::query()->where('razorpay_order_id', $orderId)->lockForUpdate()->first();
            $subs = Subscription::query()
                ->where(function ($q) use ($orderId, $payment) {
                    $q->where('payment_order_id', $orderId);
                    if ($payment) {
                        $q->orWhere('payment_record_id', $payment->id);
                        if ($payment->subscription_id) {
                            $q->orWhere('id', $payment->subscription_id);
                        }
                    }
                })
                ->lockForUpdate()
                ->get();

            if ($payment) {
                $from = $payment->status;
                if ($from !== Payment::STATUS_SUCCESS) {
                    $payment->forceFill([
                        'status' => Payment::STATUS_SUCCESS,
                        'razorpay_payment_id' => $paymentId,
                        'razorpay_signature' => $signature ?? $payment->razorpay_signature,
                        'payment_method' => $method ?? $payment->payment_method,
                        'failure_reason' => null,
                        'paid_at' => $payment->paid_at ?? now(),
                        'last_synced_at' => now(),
                    ])->save();

                    $this->logEvent($payment, "payment.captured.{$source}", $from, Payment::STATUS_SUCCESS, $source, "Verified Razorpay payment {$paymentId}", ['method' => $method], $actorId);
                } else {
                    $payment->forceFill(['last_synced_at' => now()])->save();
                }
            }

            return $subs->map(fn (Subscription $s) => $this->activateSingleSubscription($s, $paymentId, $payment));
        });
    }

    public function markAuthorized(Payment $payment, string $razorpayPaymentId, ?string $method, string $source, ?int $actorId = null): void
    {
        $payment->forceFill([
            'razorpay_payment_id' => $razorpayPaymentId,
            'payment_method' => $method ?? $payment->payment_method,
            'last_synced_at' => now(),
        ])->save();

        Subscription::query()->where('payment_order_id', $payment->razorpay_order_id)->update(['payment_id' => $razorpayPaymentId]);
        $this->logEvent($payment, 'payment.authorized', $payment->status, Payment::STATUS_PENDING, $source, "Payment {$razorpayPaymentId} authorized (capture pending)", null, $actorId);
    }

    public function markFailedByOrder(string $orderId, string $razorpayPaymentId, string $reason, string $source, ?int $actorId = null): void
    {
        DB::transaction(function () use ($orderId, $razorpayPaymentId, $reason, $source, $actorId) {
            $payment = Payment::query()->where('razorpay_order_id', $orderId)->lockForUpdate()->first();
            if ($payment && $payment->status === Payment::STATUS_PENDING) {
                $payment->forceFill([
                    'status' => Payment::STATUS_FAILED,
                    'razorpay_payment_id' => $razorpayPaymentId ?: $payment->razorpay_payment_id,
                    'failure_reason' => mb_substr($reason, 0, 250),
                    'last_synced_at' => now(),
                ])->save();

                $this->logEvent($payment, 'payment.failed', Payment::STATUS_PENDING, Payment::STATUS_FAILED, $source, $reason, ['razorpayPaymentId' => $razorpayPaymentId], $actorId);
            }

            Subscription::query()
                ->where(function ($q) use ($orderId, $payment) {
                    $q->where('payment_order_id', $orderId);
                    if ($payment) {
                        $q->orWhere('payment_record_id', $payment->id);
                    }
                })
                ->where('status', Subscription::PENDING)
                ->whereNull('paid_at')
                ->update([
                    'status' => Subscription::CANCELLED,
                    'payment_id' => $razorpayPaymentId ?: DB::raw('payment_id'),
                    'note' => mb_substr("Payment failed: {$reason}", 0, 250),
                ]);
        });
    }

    public function markCancelledByOrder(string $orderId, string $reason, string $source, ?int $actorId = null): void
    {
        DB::transaction(function () use ($orderId, $reason, $source, $actorId) {
            $payment = Payment::query()->where('razorpay_order_id', $orderId)->lockForUpdate()->first();
            if ($payment && $payment->status === Payment::STATUS_PENDING && ! $payment->paid_at) {
                $payment->forceFill([
                    'status' => Payment::STATUS_CANCELLED,
                    'failure_reason' => mb_substr($reason, 0, 250),
                    'last_synced_at' => now(),
                ])->save();
                $this->logEvent($payment, 'payment.cancelled', Payment::STATUS_PENDING, Payment::STATUS_CANCELLED, $source, $reason, null, $actorId);
            }

            Subscription::query()
                ->where('payment_order_id', $orderId)
                ->where('status', Subscription::PENDING)
                ->whereNull('paid_at')
                ->update(['status' => Subscription::CANCELLED, 'note' => mb_substr($reason, 0, 250)]);
        });
    }

    public function markRefundedByOrder(
        string $orderId,
        string $razorpayPaymentId,
        ?int $amountPaise,
        ?string $refundId,
        string $note,
        string $source,
        ?int $actorId = null,
    ): void {
        $this->markRefundedByPaymentId($razorpayPaymentId, $amountPaise, $refundId, $note, $source, $actorId, $orderId);
    }

    public function markRefundedByPaymentId(
        string $razorpayPaymentId,
        ?int $amountPaise,
        ?string $refundId,
        string $note,
        string $source,
        ?int $actorId = null,
        ?string $orderId = null,
    ): void {
        DB::transaction(function () use ($razorpayPaymentId, $amountPaise, $refundId, $note, $source, $actorId, $orderId) {
            $subs = Subscription::query()
                ->where(fn ($q) => $q->where('payment_id', $razorpayPaymentId)->when($orderId, fn ($w) => $w->orWhere('payment_order_id', $orderId)))
                ->lockForUpdate()
                ->get();

            $amountRupees = $amountPaise !== null ? intdiv($amountPaise, 100) : null;
            foreach ($subs as $sub) {
                $this->subscriptions->refund($sub, $amountRupees, $refundId, $note);
            }

            $payment = Payment::query()
                ->where(fn ($q) => $q->where('razorpay_payment_id', $razorpayPaymentId)->when($orderId, fn ($w) => $w->orWhere('razorpay_order_id', $orderId)))
                ->lockForUpdate()
                ->first();

            if ($payment && $payment->status !== Payment::STATUS_REFUNDED) {
                $from = $payment->status;
                $refundPaise = $amountPaise !== null ? min($payment->amount_paise, $amountPaise) : $payment->amount_paise;
                $payment->forceFill([
                    'status' => Payment::STATUS_REFUNDED,
                    'refund_amount_paise' => $refundPaise,
                    'razorpay_refund_id' => $refundId ?? $payment->razorpay_refund_id,
                    'refunded_at' => now(),
                    'last_synced_at' => now(),
                ])->save();
                $this->logEvent($payment, 'payment.refunded', $from, Payment::STATUS_REFUNDED, $source, $note, ['refundId' => $refundId, 'refundPaise' => $refundPaise], $actorId);
            }
        });
    }

    public function logEvent(
        Payment $payment,
        string $type,
        ?string $fromStatus,
        ?string $toStatus,
        string $source,
        string $message,
        ?array $payload = null,
        ?int $createdBy = null,
    ): PaymentEvent {
        return PaymentEvent::query()->create([
            'payment_id' => $payment->id,
            'event_type' => $type,
            'from_status' => $fromStatus,
            'to_status' => $toStatus,
            'source' => $source,
            'message' => mb_substr($message, 0, 250),
            'payload' => $payload,
            'created_by' => $createdBy,
            'created_at' => now(),
        ]);
    }

    private function activateSingleSubscription(Subscription $subscription, string $paymentId, ?Payment $payment = null): Subscription
    {
        if ($subscription->paid_at) {
            return $subscription;
        }

        $subscription->forceFill([
            'payment_id' => $paymentId,
            'paid_at' => now(),
            'payment_record_id' => $payment?->id ?? $subscription->payment_record_id,
        ])->save();

        if (in_array($subscription->status, [Subscription::PENDING, Subscription::CANCELLED], true)) {
            $this->subscriptions->activatePaid($subscription);
            if ($payment) {
                $this->logEvent($payment, 'subscription.activated', Payment::STATUS_SUCCESS, Payment::STATUS_SUCCESS, 'system', "Activated plan {$subscription->plan_name} (#{$subscription->id})");
            }
        }

        return $subscription->fresh();
    }
}
