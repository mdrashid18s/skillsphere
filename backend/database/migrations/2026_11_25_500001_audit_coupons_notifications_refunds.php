<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Gaps found in the project review:
 *  - audit_logs: every change an admin makes (who, what, when, from where)
 *  - coupons: discount codes on packages, recorded on the subscription
 *  - refunds: a refunded package is marked and stops working
 *  - notifications: in-app messages for students (package approved, new notes …)
 *  - questions.source / year: previous-year papers (PYQ) and other sources
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('user_name', 150)->nullable(); // kept if the admin account is deleted
            $table->string('action', 60);                 // e.g. plan.update, subscription.approve
            $table->string('method', 10);
            $table->string('path', 255);
            $table->string('entity_type', 60)->nullable();
            $table->string('entity_id', 60)->nullable();
            $table->json('changes')->nullable();          // request data, secrets removed
            $table->unsignedSmallInteger('status');
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index(['entity_type', 'entity_id']);
            $table->index('action');
        });

        Schema::create('coupons', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('description', 255)->nullable();
            $table->string('type', 10);                   // percent | flat
            $table->unsignedInteger('value');             // percent (1-100) or rupees
            $table->foreignId('plan_id')->nullable()->constrained()->nullOnDelete(); // null = every package
            $table->unsignedInteger('max_uses')->nullable();
            $table->unsignedInteger('max_uses_per_student')->default(1);
            $table->unsignedInteger('used_count')->default(0);
            $table->dateTime('starts_at')->nullable();
            $table->dateTime('ends_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->foreignId('coupon_id')->nullable()->after('plan_id')->constrained()->nullOnDelete();
            $table->string('coupon_code', 40)->nullable()->after('coupon_id');
            $table->unsignedInteger('list_price')->nullable()->after('amount'); // price before the coupon
            $table->dateTime('refunded_at')->nullable()->after('paid_at');
            $table->unsignedInteger('refund_amount')->nullable()->after('refunded_at');
            $table->string('refund_id', 64)->nullable()->after('refund_amount');
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('type');
            $table->morphs('notifiable');
            $table->text('data');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->string('source', 30)->default('practice')->after('marks'); // practice | pyq | ncert | mock
            $table->unsignedSmallInteger('year')->nullable()->after('source'); // exam year for PYQ
            $table->index(['source', 'year']);
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex(['source', 'year']);
            $table->dropColumn(['source', 'year']);
        });
        Schema::dropIfExists('notifications');
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('coupon_id');
            $table->dropColumn(['coupon_code', 'list_price', 'refunded_at', 'refund_amount', 'refund_id']);
        });
        Schema::dropIfExists('coupons');
        Schema::dropIfExists('audit_logs');
    }
};
