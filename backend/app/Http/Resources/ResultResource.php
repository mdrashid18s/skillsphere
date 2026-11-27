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

        return [
            'attemptId' => $a->public_id,
            'title' => $a->test->title,
            'labels' => AttemptResource::labels($a->test),
            'status' => $a->status,
            // time_up | left_window, null when the student submitted.
            'submitReason' => $a->submit_reason,
            'score' => $r->score,
            'maxScore' => $r->max_score,
            'correct' => $r->correct,
            'incorrect' => $r->incorrect,
            'unattempted' => $r->unattempted,
            'accuracy' => $r->accuracy,
            'timeTakenSeconds' => $r->time_taken_seconds,
            'durationSeconds' => $a->test->duration_minutes * 60,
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
}
