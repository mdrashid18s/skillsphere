<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Admin → Question types counts the questions of each type (deleted ones left out). Over 100k questions that
 * read half the table with a temporary table and a sort (~0.5 s cold); with this index it is read from the index alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->index(['deleted_at', 'question_type_id'], 'q_type_counts_idx');
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex('q_type_counts_idx');
        });
    }
};
