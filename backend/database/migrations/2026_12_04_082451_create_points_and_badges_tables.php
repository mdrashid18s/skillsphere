<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Student points & badges: every award is a transaction (one per test attempt, so a test never
 * counts twice), the student's running total and current badge sit on users, and each badge
 * level reached is kept with when it was unlocked (and when the student saw the celebration).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->unsignedInteger('total_points')->default(0)->after('status');
            $table->string('badge_tier', 32)->nullable()->after('total_points');
            $table->unsignedTinyInteger('badge_level')->nullable()->after('badge_tier');
        });

        Schema::create('point_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('test_attempt_id')->unique()->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('percentage');
            $table->unsignedSmallInteger('points_awarded');
            $table->string('source', 32)->default('test');
            $table->timestamp('created_at')->useCurrent();
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('badge_unlocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('badge_tier', 32);
            $table->unsignedTinyInteger('badge_level');
            $table->unsignedInteger('points');
            $table->timestamp('unlocked_at')->useCurrent();
            $table->timestamp('seen_at')->nullable();
            $table->unique(['user_id', 'badge_tier', 'badge_level']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('badge_unlocks');
        Schema::dropIfExists('point_transactions');
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['total_points', 'badge_tier', 'badge_level']);
        });
    }
};
