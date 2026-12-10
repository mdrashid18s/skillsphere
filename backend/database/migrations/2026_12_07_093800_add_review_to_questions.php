<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Review before publishing: a question saved from the admin panel goes to a reviewer, who publishes it
 * (status active) or sends it back with a reason (status rejected).
 *  - needs_review: true from the moment it is written or edited until a reviewer publishes it. Questions
 *    already in the bank count as reviewed (false).
 *  - submitted_at: when it was sent for review (the queue's order); review_note: why it was not published.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->boolean('needs_review')->default(false)->after('status');
            $table->timestamp('submitted_at')->nullable()->after('needs_review');
            $table->foreignId('reviewed_by')->nullable()->after('submitted_at')->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable()->after('reviewed_by');
            $table->text('review_note')->nullable()->after('reviewed_at');
            $table->index(['status', 'submitted_at']);
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex(['status', 'submitted_at']);
            $table->dropConstrainedForeignId('reviewed_by');
            $table->dropColumn(['needs_review', 'submitted_at', 'reviewed_at', 'review_note']);
        });
    }
};
