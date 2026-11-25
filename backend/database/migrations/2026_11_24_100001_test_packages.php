<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Plans become packages: "₹X for N tests + notes" instead of a yearly subscription.
 *  - plans.test_count: tests included (null = unlimited); plans.features: what else is included (notes, …)
 *  - plans.duration_days becomes optional validity (null = valid until the tests are used up)
 *  - subscriptions snapshot test_count/features; test_attempts.subscription_id records which package a test used
 *    (null = one of the free tests).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->unsignedInteger('test_count')->nullable()->after('price');
            $table->json('features')->nullable()->after('test_count');
            $table->unsignedSmallInteger('duration_days')->nullable()->change();
        });
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->unsignedInteger('test_count')->nullable()->after('amount');
            $table->json('features')->nullable()->after('test_count');
            $table->unsignedSmallInteger('duration_days')->nullable()->change();
        });
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->foreignId('subscription_id')->nullable()->after('user_id')->constrained()->nullOnDelete();
        });

        // Existing plans → packages (tests in proportion to the price, notes included, no expiry).
        $features = json_encode(['Chapter-wise notes', 'Detailed solutions & result analysis', 'Skill score & topic mastery']);
        foreach (DB::table('plans')->get() as $p) {
            DB::table('plans')->where('id', $p->id)->update(['test_count' => self::testsFor((int) $p->price), 'features' => $features, 'duration_days' => null]);
        }
        foreach (DB::table('subscriptions')->get() as $s) {
            DB::table('subscriptions')->where('id', $s->id)->update(['test_count' => self::testsFor((int) $s->amount), 'features' => $features]);
        }
    }

    /** Default number of tests for a price (₹299 → 30 … ₹1,999 → 150). */
    public static function testsFor(int $price): int
    {
        return match (true) {
            $price <= 299 => 30,
            $price <= 499 => 50,
            $price <= 699 => 75,
            $price <= 999 => 100,
            $price <= 1499 => 120,
            default => 150,
        };
    }

    public function down(): void
    {
        Schema::table('test_attempts', fn (Blueprint $table) => $table->dropConstrainedForeignId('subscription_id'));
        Schema::table('subscriptions', fn (Blueprint $table) => $table->dropColumn(['test_count', 'features']));
        Schema::table('plans', fn (Blueprint $table) => $table->dropColumn(['test_count', 'features']));
    }
};
