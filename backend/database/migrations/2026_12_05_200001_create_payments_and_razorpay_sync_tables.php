<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Payment Tracking, Event Timeline, Razorpay Webhook Audit & Scheduled Sync:
 *  - `payments`: canonical integer-paise payment ledger connected to `users`, `plans`, and `subscriptions`
 *  - `payment_events`: chronological timeline per payment (creation, webhook, sync, refund, activation)
 *  - `razorpay_webhook_events`: verified, idempotent webhook log (prevents duplicate webhook processing)
 *  - `payment_sync_logs`: audit trail of automatic cron and manual Razorpay synchronization runs
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('subscription_id')->nullable()->constrained()->nullOnDelete();
            $table->string('plan_name', 160);
            $table->string('provider', 24)->default('razorpay')->index(); // razorpay | manual
            $table->unsignedBigInteger('plan_price_paise')->default(0);
            $table->unsignedBigInteger('discount_paise')->default(0);
            $table->unsignedBigInteger('amount_paise')->default(0);
            $table->unsignedBigInteger('refund_amount_paise')->nullable();
            $table->string('currency', 8)->default('INR');
            $table->string('status', 24)->default('pending')->index(); // pending | success | failed | refunded | cancelled
            $table->string('razorpay_order_id', 80)->nullable()->index();
            $table->string('razorpay_payment_id', 80)->nullable()->index();
            $table->string('razorpay_signature', 255)->nullable();
            $table->string('razorpay_refund_id', 80)->nullable();
            $table->string('payment_method', 40)->nullable();
            $table->string('failure_reason', 255)->nullable();
            $table->timestamp('paid_at')->nullable()->index();
            $table->timestamp('refunded_at')->nullable();
            $table->timestamp('last_synced_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index(['status', 'paid_at']);
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->foreignId('payment_record_id')->nullable()->after('payment_id')->constrained('payments')->nullOnDelete();
        });

        Schema::create('payment_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payment_id')->constrained('payments')->cascadeOnDelete();
            $table->string('event_type', 64)->index();
            $table->string('from_status', 24)->nullable();
            $table->string('to_status', 24)->nullable();
            $table->string('source', 32)->default('system'); // system | client | webhook | cron | admin_manual
            $table->string('message', 255);
            $table->json('payload')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['payment_id', 'created_at']);
        });

        Schema::create('razorpay_webhook_events', function (Blueprint $table) {
            $table->id();
            $table->string('event_id', 128)->nullable()->unique();
            $table->string('payload_hash', 64)->index();
            $table->string('event_type', 80)->index();
            $table->string('razorpay_order_id', 80)->nullable()->index();
            $table->string('razorpay_payment_id', 80)->nullable()->index();
            $table->boolean('signature_valid')->default(false);
            $table->string('status', 24)->default('processed'); // processed | duplicate | ignored | failed
            $table->text('error_message')->nullable();
            $table->json('payload');
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('payment_sync_logs', function (Blueprint $table) {
            $table->id();
            $table->string('trigger', 24)->default('cron'); // cron | manual
            $table->unsignedInteger('checked_count')->default(0);
            $table->unsignedInteger('updated_count')->default(0);
            $table->unsignedInteger('still_pending_count')->default(0);
            $table->unsignedInteger('failed_count')->default(0);
            $table->json('details')->nullable();
            $table->foreignId('triggered_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at');
            $table->timestamp('finished_at')->nullable();
        });

        // Backfill historical subscriptions into `payments` (integer paise = amount * 100) without losing history.
        $existingSubs = DB::table('subscriptions')->orderBy('id')->get();
        $groups = $existingSubs->groupBy(fn ($s) => $s->payment_order_id ? 'order:'.$s->payment_order_id : 'sub:'.$s->id);

        foreach ($groups as $group) {
            $first = $group->first();
            $listRupees = (int) $group->sum(fn ($s) => (int) ($s->list_price ?? $s->amount));
            $paidRupees = (int) $group->sum('amount');
            $refundRupees = $group->contains(fn ($s) => $s->refunded_at !== null)
                ? (int) $group->sum(fn ($s) => (int) ($s->refund_amount ?? 0))
                : null;

            $status = match (true) {
                $first->refunded_at !== null || $first->status === 'refunded' => 'refunded',
                $first->paid_at !== null || ($first->starts_at !== null && in_array($first->status, ['active', 'cancelled'], true)) => 'success',
                $first->status === 'cancelled' || $first->status === 'rejected' => 'cancelled',
                default => 'pending',
            };

            $provider = $first->payment_provider === 'razorpay' ? 'razorpay' : 'manual';
            $paidAt = $first->paid_at ?? ($status === 'success' ? $first->starts_at : null);

            $paymentId = DB::table('payments')->insertGetId([
                'user_id' => $first->user_id,
                'plan_id' => $first->plan_id,
                'subscription_id' => $first->id,
                'plan_name' => $group->pluck('plan_name')->unique()->implode(' + '),
                'provider' => $provider,
                'plan_price_paise' => max(0, $listRupees) * 100,
                'discount_paise' => max(0, $listRupees - $paidRupees) * 100,
                'amount_paise' => max(0, $paidRupees) * 100,
                'refund_amount_paise' => $refundRupees !== null ? max(0, $refundRupees) * 100 : null,
                'currency' => 'INR',
                'status' => $status,
                'razorpay_order_id' => $first->payment_order_id,
                'razorpay_payment_id' => $first->payment_id,
                'razorpay_refund_id' => $first->refund_id,
                'paid_at' => $paidAt,
                'refunded_at' => $first->refunded_at,
                'created_at' => $first->created_at ?? now(),
                'updated_at' => $first->updated_at ?? now(),
            ]);

            DB::table('subscriptions')->whereIn('id', $group->pluck('id')->all())->update(['payment_record_id' => $paymentId]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_sync_logs');
        Schema::dropIfExists('razorpay_webhook_events');
        Schema::dropIfExists('payment_events');

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('payment_record_id');
        });

        Schema::dropIfExists('payments');
    }
};
