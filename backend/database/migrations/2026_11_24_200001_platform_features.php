<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Password reset codes, online payments, notes, question images and reports, and focus tracking.
 */
return new class extends Migration
{
    public function up(): void
    {
        // The same one-time-code table serves email verification and password reset.
        Schema::table('email_verifications', function (Blueprint $table) {
            $table->string('purpose', 16)->default('verify')->after('email');
            $table->index(['user_id', 'purpose']);
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            $table->string('payment_provider', 20)->nullable()->after('note');
            $table->string('payment_order_id', 64)->nullable()->unique()->after('payment_provider');
            $table->string('payment_id', 64)->nullable()->after('payment_order_id');
            $table->dateTime('paid_at')->nullable()->after('payment_id');
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->string('image_path')->nullable()->after('explanation');
        });

        Schema::table('test_attempts', function (Blueprint $table) {
            // Times the student left the test window (switched tab/app or exited full screen).
            $table->unsignedSmallInteger('focus_losses')->default(0);
            // The sign-in (Sanctum token) the test is running on: answers from another device are refused.
            $table->unsignedBigInteger('device_token_id')->nullable();
        });

        Schema::create('notes', function (Blueprint $table) {
            $table->id();
            // Owner: exactly one of class_id / entrance_exam_id (like subjects).
            $table->foreignId('class_id')->nullable()->constrained('classes')->cascadeOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('subject_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('topic_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 160);
            $table->text('body')->nullable();
            $table->string('file_path')->nullable();
            $table->string('file_name')->nullable();
            $table->unsignedInteger('file_size')->nullable();
            // A free note can be read by every signed-in student; the rest need the package.
            $table->boolean('is_free')->default(false);
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('display_order')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['class_id', 'is_active']);
            $table->index(['entrance_exam_id', 'is_active']);
        });

        Schema::create('question_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('attempt_id')->nullable()->constrained('test_attempts')->nullOnDelete();
            $table->string('reason', 32); // wrong_answer | typo | unclear | other
            $table->string('message', 500)->nullable();
            $table->string('status', 16)->default('open'); // open | resolved | dismissed
            $table->foreignId('resolved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->dateTime('resolved_at')->nullable();
            $table->timestamps();

            $table->unique(['question_id', 'user_id']);
            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('question_reports');
        Schema::dropIfExists('notes');
        Schema::table('test_attempts', fn (Blueprint $table) => $table->dropColumn(['focus_losses', 'device_token_id']));
        Schema::table('questions', fn (Blueprint $table) => $table->dropColumn('image_path'));
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropUnique(['payment_order_id']);
            $table->dropColumn(['payment_provider', 'payment_order_id', 'payment_id', 'paid_at']);
        });
        Schema::table('email_verifications', function (Blueprint $table) {
            $table->dropIndex(['user_id', 'purpose']);
            $table->dropColumn('purpose');
        });
    }
};
