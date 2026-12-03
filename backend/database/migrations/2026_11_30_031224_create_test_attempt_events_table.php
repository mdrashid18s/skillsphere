<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Test log: everything that happened in one test, from start to submit (manual or automatic).
 *  - server events: started, warning (left the screen, counted), device switched, submitted / auto-submitted
 *  - browser events: opened / refreshed, option chosen or cleared, marked for review, moved between
 *    questions, opened the submit box, switched tab or app (with time away), left / re-entered full screen,
 *    copy / paste / right-click, offline / online, page closed
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('test_attempt_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('test_attempt_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 40);
            $table->string('source', 10)->default('client'); // client | server
            $table->unsignedSmallInteger('question_no')->nullable(); // 1-based position in the paper
            $table->json('data')->nullable();
            $table->unsignedInteger('duration_ms')->nullable(); // e.g. time away from the test screen
            $table->string('ip_address', 45)->nullable();
            $table->string('device_type', 10)->nullable();
            $table->timestamp('occurred_at', 3);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['test_attempt_id', 'occurred_at']);
            $table->index(['test_attempt_id', 'type']);
            $table->index(['user_id', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('test_attempt_events');
    }
};
