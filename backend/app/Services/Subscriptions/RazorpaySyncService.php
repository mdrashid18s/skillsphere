<?php

namespace App\Services\Subscriptions;

use App\Exceptions\ApiException;
use App\Models\Payment;
use App\Models\PaymentSyncLog;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Synchronizes pending Razorpay transactions directly with the Razorpay Orders/Payments API.
 * Used by both the scheduled Laravel Cron command (`payments:sync-razorpay`) and Admin's manual Refresh button.
 * Finalized records (`success`, `failed`, `refunded`, `cancelled`) are never re-queried unnecessarily.
 */
class RazorpaySyncService
{
    public function __construct(private readonly PaymentService $payments) {}

    /** @return array<string, mixed> */
    public function syncPending(?int $adminId = null, string $trigger = 'cron'): array
    {
        $startedAt = now();

        if (! $this->payments->enabled()) {
            $summary = [
                'trigger' => $trigger,
                'enabled' => false,
                'checked' => 0,
                'updated' => 0,
                'stillPending' => 0,
                'failedToSync' => 0,
                'syncedAt' => $startedAt->toIso8601String(),
                'details' => [],
            ];
            PaymentSyncLog::query()->create([
                'trigger' => $trigger,
                'checked_count' => 0,
                'updated_count' => 0,
                'still_pending_count' => 0,
                'failed_count' => 0,
                'details' => ['reason' => 'razorpay_not_configured'],
                'triggered_by' => $adminId,
                'started_at' => $startedAt,
                'finished_at' => now(),
            ]);

            return $summary;
        }

        // Prevent duplicate simultaneous cron + manual refresh runs.
        $lock = Cache::lock('razorpay:pending_sync', 60);
        if (! $lock->get()) {
            if ($trigger === 'manual') {
                throw new ApiException(409, 'Payment synchronization is already in progress. Please wait a few seconds.', 'sync_in_progress');
            }

            return [
                'trigger' => $trigger,
                'enabled' => true,
                'skipped' => true,
                'checked' => 0,
                'updated' => 0,
                'stillPending' => 0,
                'failedToSync' => 0,
                'syncedAt' => $startedAt->toIso8601String(),
                'details' => [],
            ];
        }

        try {
            $pending = Payment::query()
                ->where('provider', Payment::PROVIDER_RAZORPAY)
                ->where('status', Payment::STATUS_PENDING)
                ->whereNotNull('razorpay_order_id')
                ->orderBy('id')
                ->limit(100)
                ->get();

            $checked = 0;
            $updated = 0;
            $stillPending = 0;
            $failedToSync = 0;
            $details = [];
            $expiryMins = max(2, (int) config('services.razorpay.pending_expiry_minutes', 15));

            foreach ($pending as $payment) {
                $checked++;
                $orderId = (string) $payment->razorpay_order_id;
                try {
                    $response = Http::withBasicAuth((string) config('services.razorpay.key_id'), (string) config('services.razorpay.key_secret'))
                        ->timeout(10)
                        ->get("https://api.razorpay.com/v1/orders/{$orderId}/payments");

                    if (! $response->successful()) {
                        $failedToSync++;
                        $payment->forceFill(['last_synced_at' => now()])->save();
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'api_error', 'httpStatus' => $response->status()];
                        Log::warning('Razorpay sync non-2xx response', ['order_id' => $orderId, 'status' => $response->status()]);

                        continue;
                    }

                    $items = collect($response->json('items') ?? []);
                    $captured = $items->firstWhere('status', 'captured');
                    $refunded = $items->firstWhere('status', 'refunded');
                    $authorized = $items->firstWhere('status', 'authorized');
                    $failed = $items->firstWhere('status', 'failed');
                    $source = $trigger === 'manual' ? 'admin_manual' : 'cron';

                    if ($captured) {
                        $this->payments->markPaidByOrder(
                            $orderId,
                            (string) $captured['id'],
                            $source,
                            null,
                            $captured['method'] ?? null,
                            $adminId,
                        );
                        $updated++;
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'updated_success', 'razorpayPaymentId' => (string) $captured['id']];
                    } elseif ($refunded) {
                        $this->payments->markPaidByOrder($orderId, (string) $refunded['id'], $source, null, $refunded['method'] ?? null, $adminId);
                        $this->payments->markRefundedByOrder(
                            $orderId,
                            (string) $refunded['id'],
                            isset($refunded['amount_refunded']) ? (int) $refunded['amount_refunded'] : null,
                            null,
                            'Synced refund from Razorpay',
                            $source,
                            $adminId,
                        );
                        $updated++;
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'updated_refunded'];
                    } elseif ($authorized) {
                        $this->payments->markAuthorized(
                            $payment,
                            (string) $authorized['id'],
                            $authorized['method'] ?? null,
                            $source,
                            $adminId,
                        );
                        $stillPending++;
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'still_authorized'];
                    } elseif ($failed) {
                        $reason = (string) ($failed['error_description'] ?? $failed['error_reason'] ?? 'Payment failed on Razorpay');
                        $this->payments->markFailedByOrder($orderId, (string) ($failed['id'] ?? ''), $reason, $source, $adminId);
                        $updated++;
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'updated_failed', 'reason' => $reason];
                    } elseif ($payment->created_at->lt(now()->subMinutes($expiryMins))) {
                        $this->payments->markCancelledByOrder($orderId, 'Order expired without payment completion', $source, $adminId);
                        $updated++;
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'updated_cancelled'];
                    } else {
                        $payment->forceFill(['last_synced_at' => now()])->save();
                        $this->payments->logEvent($payment, 'sync.checked', $payment->status, $payment->status, $source, 'Checked Razorpay: awaiting payment confirmation', null, $adminId);
                        $stillPending++;
                        $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'still_pending'];
                    }
                } catch (\Throwable $e) {
                    $failedToSync++;
                    Log::error('Razorpay sync exception', ['order_id' => $orderId, 'error' => $e->getMessage()]);
                    $details[] = ['paymentId' => (string) $payment->id, 'orderId' => $orderId, 'outcome' => 'sync_error'];
                }
            }

            $finishedAt = now();
            PaymentSyncLog::query()->create([
                'trigger' => $trigger,
                'checked_count' => $checked,
                'updated_count' => $updated,
                'still_pending_count' => $stillPending,
                'failed_count' => $failedToSync,
                'details' => array_slice($details, 0, 50),
                'triggered_by' => $adminId,
                'started_at' => $startedAt,
                'finished_at' => $finishedAt,
            ]);

            return [
                'trigger' => $trigger,
                'enabled' => true,
                'checked' => $checked,
                'updated' => $updated,
                'stillPending' => $stillPending,
                'failedToSync' => $failedToSync,
                'syncedAt' => $finishedAt->toIso8601String(),
                'details' => $details,
            ];
        } finally {
            $lock->release();
        }
    }
}
