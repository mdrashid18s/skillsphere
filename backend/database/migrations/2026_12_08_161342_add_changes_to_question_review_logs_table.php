<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What a reviewer changed: for a correction every changed field with its value before and after,
 * for a delete the question as it was (App\Support\QuestionChanges).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('question_review_logs', function (Blueprint $table) {
            $table->json('changes')->nullable()->after('reason');
            $table->index(['action', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('question_review_logs', function (Blueprint $table) {
            $table->dropIndex(['action', 'created_at']);
            $table->dropColumn('changes');
        });
    }
};
