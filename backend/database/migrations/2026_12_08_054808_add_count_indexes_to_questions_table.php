<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Covering indexes for the question counts (catalog, dashboards, content health, ranking, PYQs,
 * review). Each count is answered from the index alone instead of reading every question row.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            // Live questions per subject / topic / difficulty / source (ranking, content health, topic counts).
            $table->index(['status', 'deleted_at', 'subject_id', 'topic_id', 'difficulty', 'source'], 'q_live_subject_counts_idx');
            // Live questions per course, and PYQ papers per subject and year.
            $table->index(['status', 'deleted_at', 'class_id', 'entrance_exam_id', 'source', 'year', 'subject_id'], 'q_live_course_counts_idx');
            // All questions (any status) per course / subject / topic: the admin catalog and totals.
            $table->index(['deleted_at', 'class_id', 'entrance_exam_id', 'subject_id', 'topic_id'], 'q_all_course_counts_idx');
            // Published today / latest published (review desk).
            $table->index(['status', 'reviewed_at'], 'q_status_reviewed_idx');
            // Sent for review today / this week / per day (review dashboard).
            $table->index('submitted_at', 'q_submitted_at_idx');
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex('q_live_subject_counts_idx');
            $table->dropIndex('q_live_course_counts_idx');
            $table->dropIndex('q_all_course_counts_idx');
            $table->dropIndex('q_status_reviewed_idx');
            $table->dropIndex('q_submitted_at_idx');
        });
    }
};
