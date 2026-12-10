<?php

namespace App\Http\Resources;

use App\Models\TestResult;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property TestResult $resource */
class ResultResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $r = $this->resource->loadMissing('attempt.test');
        $a = $r->attempt;
        $snap = $a->test_snapshot ?? [];
        $durationMinutes = (int) ($snap['duration_minutes'] ?? $a->test->duration_minutes);

        return [
            'attemptId' => $a->public_id,
            'testId' => (string) $a->test_id,
            'isAdminManaged' => (bool) $a->test->is_admin_managed,
            'level' => $a->test_level ?? $a->test->level,
            'title' => (string) ($snap['title'] ?? $a->test->title),
            'labels' => AttemptResource::labels($a->test),
            'status' => $a->status,
            // time_up | left_window, null when the student submitted.
            'submitReason' => $a->submit_reason,
            'score' => $r->score,
            'maxScore' => $r->max_score,
            'correct' => $r->correct,
            'incorrect' => $r->incorrect,
            // Of the incorrect ones: multiple-correct answers that were partly right and earned some marks.
            'partial' => (int) $r->partial,
            'unattempted' => $r->unattempted,
            'marks' => self::marks($r, $snap),
            'accuracy' => $r->accuracy,
            'timeTakenSeconds' => $r->time_taken_seconds,
            'durationSeconds' => $durationMinutes * 60,
            'skillScore' => $r->overall_skill_score,
            'skillScoreDelta' => $r->skill_score_delta,
            'percentile' => null, // computed by a nightly job once populations are large enough
            'topicPerformance' => $r->topic_performance,
            'difficultyPerformance' => $r->difficulty_performance,
            'progression' => $r->progression,
            'strengths' => $r->strengths,
            'improvements' => $r->improvements,
            'submittedAt' => $a->submitted_at->toIso8601String(),
        ];
    }

    /**
     * Marks won by right answers, lost to wrong ones and won by partly right ones, plus the test's marking
     * (so the result never assumes +4 / −1). From each answer's marks; older results without them use the
     * test's marks per question and negative marks.
     *
     * @param  array<string, mixed>  $snap
     * @return array{perQuestion: int, negative: float|int, fromCorrect: int, fromWrong: int, fromPartial: int}
     */
    private static function marks(TestResult $r, array $snap): array
    {
        $test = $r->attempt->test;
        $perQuestion = (int) ($snap['marks_per_question'] ?? $test->marks_per_question);
        $negative = (float) ($snap['negative_marks'] ?? $test->negative_marks) + 0;
        $sums = $r->attempt->answers()->toBase()->whereNotNull('score')->selectRaw(
            'COUNT(*) AS n, SUM(CASE WHEN is_correct = 1 THEN score ELSE 0 END) AS won, SUM(CASE WHEN score < 0 THEN score ELSE 0 END) AS lost, SUM(CASE WHEN is_correct = 0 AND score > 0 THEN score ELSE 0 END) AS partial'
        )->reorder()->first();

        if ((int) ($sums->n ?? 0) > 0) {
            return ['perQuestion' => $perQuestion, 'negative' => $negative, 'fromCorrect' => (int) $sums->won, 'fromWrong' => (int) $sums->lost, 'fromPartial' => (int) $sums->partial];
        }

        return ['perQuestion' => $perQuestion, 'negative' => $negative, 'fromCorrect' => (int) $r->correct * $perQuestion, 'fromWrong' => (int) round(-$r->incorrect * $negative), 'fromPartial' => 0];
    }
}
