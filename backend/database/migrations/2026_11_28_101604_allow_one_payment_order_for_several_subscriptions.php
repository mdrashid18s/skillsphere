<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cart checkout: one Razorpay order can pay for several packages (one subscription per package),
 * so the order id is no longer unique on subscriptions, only indexed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropUnique(['payment_order_id']);
            $table->index('payment_order_id');
        });
    }

    public function down(): void
    {
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropIndex(['payment_order_id']);
            $table->unique('payment_order_id');
        });
    }
};
