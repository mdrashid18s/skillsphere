<?php

use App\Models\TestAttempt;
use App\Services\Testing\AttemptService;
use Illuminate\Database\Migrations\Migration;

/**
 * Data only: questions marked "Review later" in tests already submitted go to the students'
 * Saved questions, as they now do on every submit. Safe to run again (existing saves are kept).
 */
return new class extends Migration
{
    public function up(): void
    {
        TestAttempt::query()
            ->where('status', '!=', TestAttempt::IN_PROGRESS)
            ->whereHas('answers', fn ($q) => $q->where('marked_for_review', true))
            ->chunkById(200, function ($attempts) {
                foreach ($attempts as $attempt) {
                    AttemptService::saveReviewLaterQuestions($attempt);
                }
            });
    }

    public function down(): void
    {
        // Saved questions are the students' own list now; nothing to undo.
    }
};
