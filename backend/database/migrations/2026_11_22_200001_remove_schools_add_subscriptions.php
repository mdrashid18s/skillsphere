<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Single platform, no schools:
 *  - Students sign up directly on the platform; the super admin manages everything.
 *  - School admin accounts are removed (the role no longer exists); students are kept.
 *  - School-only questions join the shared bank.
 *  - Every student gets a number of free tests (platform setting "free_tests", default 5),
 *    after which an active subscription is required to start a test.
 */
return new class extends Migration
{
    public function up(): void
    {
        $schoolAdmins = DB::table('users')->where('role', 'admin')->pluck('id');
        DB::table('personal_access_tokens')->where('tokenable_type', 'App\\Models\\User')->whereIn('tokenable_id', $schoolAdmins)->delete();
        DB::table('users')->whereIn('id', $schoolAdmins)->delete();

        Schema::table('questions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('school_id');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('school_id');
        });
        Schema::dropIfExists('schools');

        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('description', 255)->nullable();
            $table->unsignedInteger('price'); // whole rupees
            $table->unsignedSmallInteger('duration_days');
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->nullable()->constrained()->nullOnDelete();
            $table->string('plan_name', 80); // snapshot, survives plan edits/deletes
            $table->unsignedInteger('amount')->default(0);
            $table->unsignedSmallInteger('duration_days');
            $table->string('status', 20)->default('pending'); // pending | active | rejected | cancelled
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->string('note', 255)->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['user_id', 'status', 'ends_at']);
            $table->index(['status', 'created_at']);
        });

        $now = now();
        DB::table('plans')->insert([
            ['name' => 'Monthly', 'description' => 'Unlimited tests for 30 days', 'price' => 199, 'duration_days' => 30, 'is_active' => true, 'sort_order' => 1, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Quarterly', 'description' => 'Unlimited tests for 90 days', 'price' => 499, 'duration_days' => 90, 'is_active' => true, 'sort_order' => 2, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Yearly', 'description' => 'Unlimited tests for a full year', 'price' => 1499, 'duration_days' => 365, 'is_active' => true, 'sort_order' => 3, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('plans');

        Schema::create('schools', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('name');
            $table->string('city', 120)->nullable();
            $table->string('contact_email')->nullable();
            $table->string('logo_url')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('school_id')->nullable()->after('id')->constrained()->restrictOnDelete();
        });
        Schema::table('questions', function (Blueprint $table) {
            $table->foreignId('school_id')->nullable()->after('id')->constrained()->restrictOnDelete();
        });
    }
};
