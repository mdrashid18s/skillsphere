<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Two counts that read whole tables without them:
 *  - Review dashboard / question bank count questions by status (deleted ones left out): 3.0 s cold over
 *    100k questions, 0.23 s with (deleted_at, status), read from the index alone.
 *  - Admin → Activity summary groups page views per student in a date window: 0.17 s → 0.03 s with
 *    (event_category, event_action, created_at, user_id), also read from the index alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->index(['deleted_at', 'status'], 'q_status_counts_idx');
        });

        Schema::table('activity_logs', function (Blueprint $table) {
            $table->index(['event_category', 'event_action', 'created_at', 'user_id'], 'activity_event_window_user_idx');
        });
    }

    public function down(): void
    {
        Schema::table('activity_logs', function (Blueprint $table) {
            $table->dropIndex('activity_event_window_user_idx');
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex('q_status_counts_idx');
        });
    }
};
