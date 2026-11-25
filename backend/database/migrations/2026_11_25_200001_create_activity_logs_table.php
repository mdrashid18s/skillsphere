<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Visitor / student journey: every page view, page leave (with time spent), back navigation,
 * click, form step, test action and error, per browser session. Same layout as the activity_logs
 * table of the Hope project, with user_id (student) in place of donor_id and duration_ms added.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->string('session_id', 100);
            $table->string('user_type', 50)->default('guest'); // guest | student | super_admin | content_manager
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('email', 150)->nullable();
            $table->string('name', 150)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('page_url', 500);
            $table->string('page_title')->nullable();
            $table->string('referrer', 500)->nullable();
            $table->string('event_category', 100); // page | navigation | click | form | auth | test | payment | notes | error …
            $table->string('event_action', 100);   // view | leave | back | forward | submit | start | …
            $table->string('event_label')->nullable();
            $table->json('event_data')->nullable();
            $table->integer('step_number')->nullable();
            $table->string('status', 50)->default('info'); // info | success | warning | error
            $table->text('error_message')->nullable();
            $table->unsignedInteger('duration_ms')->nullable(); // time spent on the page (page leave)
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->string('device_type', 50)->nullable(); // desktop | mobile | tablet
            $table->timestamps();

            $table->index(['session_id', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index(['email', 'created_at']);
            $table->index('user_type');
            $table->index(['event_category', 'event_action', 'created_at']);
            $table->index('status');
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
    }
};
