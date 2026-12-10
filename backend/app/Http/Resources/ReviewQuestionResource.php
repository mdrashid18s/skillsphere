<?php

namespace App\Http\Resources;

use App\Models\Question;
use App\Models\StudentAnswer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Post-submission review item, including the correct answer and explanation.
 * Only served by ResultController::review after the attempt is submitted.
 *
 * @property StudentAnswer $resource
 */
class ReviewQuestionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $s = $this->resource;
        $q = $s->question;

        return [
            'id' => (string) $q->id,
            'number' => $s->position,
            'text' => $q->text,
            'textHtml' => $q->text_html,
            'textHi' => $q->text_hi,
            'imageUrl' => $q->imageUrl(),
            'reported' => (bool) ($q->reported_by_me ?? false),
            'options' => collect($s->option_order)->values()->map(fn ($stored, $i) => [
                'key' => Question::OPTION_LABELS[$i],
                'text' => $q->options->firstWhere('label', $stored)?->text,
                'html' => $q->options->firstWhere('label', $stored)?->text_html,
                'textHi' => $q->options->firstWhere('label', $stored)?->text_hi,
                'imageUrl' => $q->options->firstWhere('label', $stored)?->imageUrl(),
            ])->all(),
            // Single correct: "B". Multiple correct: every correct key, e.g. "AC" (as the student saw them).
            'type' => $q->questionType()->key,
            'multiple' => $q->isMultipleCorrect(),
            'selected' => $s->displayKeyFor($s->selected_label),
            'correctOption' => $s->displayKeyFor($q->correctLabels()),
            // Marks this answer earned (partial or negative too); null = not answered / older results.
            'score' => $s->score,
            'explanation' => $q->explanation,
            'explanationHtml' => $q->explanation_html,
            'explanationHi' => $q->explanation_hi,
            'topic' => $q->topic->name,
            'difficulty' => $q->difficulty,
            'marks' => $q->marks,
            'timeSpent' => $s->time_spent,
        ];
    }
}
