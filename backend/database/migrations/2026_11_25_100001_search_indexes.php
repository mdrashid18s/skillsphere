<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Indexes for the queries the app runs most: question bank search and filters, paper building,
 * free-test counting, leaderboard / analytics date ranges, mistakes, revenue and student lists.
 * Full-text indexes (question text, note titles) are MySQL / MariaDB only.
 */
return new class extends Migration
{
    private function fullText(): bool
    {
        return in_array(Schema::getConnection()->getDriverName(), ['mysql', 'mariadb'], true);
    }

    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            // Paper building: active questions of one subject of a class / exam.
            $table->index(['subject_id', 'status', 'difficulty'], 'questions_subject_status_diff_idx');
            $table->index(['topic_id', 'status', 'difficulty'], 'questions_topic_status_diff_idx');
            // Question bank list: newest first.
            $table->index('updated_at', 'questions_updated_at_idx');
            if ($this->fullText()) {
                $table->fullText('text', 'questions_text_fulltext');
            }
        });

        Schema::table('test_attempts', function (Blueprint $table) {
            // Free tests counted per student (subscription_id null); student history newest first.
            $table->index(['user_id', 'subscription_id'], 'attempts_user_subscription_idx');
            $table->index(['user_id', 'id'], 'attempts_user_id_idx');
            // Leaderboard and adaptive engine windows (submitted in the last N days).
            $table->index(['submitted_at', 'test_id'], 'attempts_submitted_test_idx');
        });

        Schema::table('student_answers', function (Blueprint $table) {
            // Mistakes (wrong answers of an attempt) and per-question statistics.
            $table->index(['test_attempt_id', 'is_correct'], 'answers_attempt_correct_idx');
            $table->index(['question_id', 'is_correct'], 'answers_question_correct_idx');
        });

        Schema::table('test_results', function (Blueprint $table) {
            // Admin analytics: results of the last 30 days.
            $table->index('created_at', 'results_created_at_idx');
        });

        Schema::table('subscriptions', function (Blueprint $table) {
            // Revenue by month and package.
            $table->index(['status', 'starts_at'], 'subscriptions_status_starts_idx');
            $table->index(['user_id', 'class_id', 'entrance_exam_id', 'status'], 'subscriptions_user_scope_idx');
        });

        Schema::table('users', function (Blueprint $table) {
            // Student lists (role + newest first) and suspended filter.
            $table->index(['role', 'status', 'id'], 'users_role_status_idx');
            $table->index('name', 'users_name_idx');
        });

        Schema::table('performance_analytics', function (Blueprint $table) {
            // Admin dashboard: one dimension over a date range.
            $table->index(['dimension', 'date'], 'analytics_dimension_date_idx');
        });

        Schema::table('subjects', function (Blueprint $table) {
            $table->index(['class_id', 'is_active', 'display_order'], 'subjects_class_active_idx');
            $table->index(['entrance_exam_id', 'is_active', 'display_order'], 'subjects_exam_active_idx');
        });

        Schema::table('notes', function (Blueprint $table) {
            if ($this->fullText()) {
                $table->fullText('title', 'notes_title_fulltext');
            }
        });
    }

    public function down(): void
    {
        Schema::table('notes', function (Blueprint $table) {
            if ($this->fullText()) {
                $table->dropFullText('notes_title_fulltext');
            }
        });
        Schema::table('subjects', function (Blueprint $table) {
            $table->dropIndex('subjects_class_active_idx');
            $table->dropIndex('subjects_exam_active_idx');
        });
        Schema::table('performance_analytics', fn (Blueprint $table) => $table->dropIndex('analytics_dimension_date_idx'));
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex('users_role_status_idx');
            $table->dropIndex('users_name_idx');
        });
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropIndex('subscriptions_status_starts_idx');
            $table->dropIndex('subscriptions_user_scope_idx');
        });
        Schema::table('test_results', fn (Blueprint $table) => $table->dropIndex('results_created_at_idx'));
        Schema::table('student_answers', function (Blueprint $table) {
            $table->dropIndex('answers_attempt_correct_idx');
            $table->dropIndex('answers_question_correct_idx');
        });
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->dropIndex('attempts_user_subscription_idx');
            $table->dropIndex('attempts_user_id_idx');
            $table->dropIndex('attempts_submitted_test_idx');
        });
        Schema::table('questions', function (Blueprint $table) {
            if ($this->fullText()) {
                $table->dropFullText('questions_text_fulltext');
            }
            $table->dropIndex('questions_subject_status_diff_idx');
            $table->dropIndex('questions_topic_status_diff_idx');
            $table->dropIndex('questions_updated_at_idx');
        });
    }
};
