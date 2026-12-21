<?php

namespace App\Services\Testing;

use App\Models\Category;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\Topic;
use App\Services\Scoring\AnswerMarker;
use Illuminate\Support\Facades\DB;

class QuestionBankService
{
    /**
     * Create or update a question with its options (2 to 6) in one transaction.
     * $byReviewer: a reviewer's own correction — the question keeps its status (a live question stays
     * live, a waiting one keeps waiting), since the reviewer is the one who publishes.
     */
    public function save(array $v, ?Question $question = null, ?int $userId = null, bool $byReviewer = false, bool $assignReview = true): Question
    {
        return DB::transaction(function () use ($v, $question, $userId, $byReviewer, $assignReview) {
            $isClass = $v['category'] === 'class';
            // Questions are added per topic; internally they go to the topic's hidden group
            // (an edited question that stays in the same topic keeps its group).
            $subtopicId = $question && (int) $question->topic_id === (int) $v['topicId'] && $question->subtopic_id
                ? $question->subtopic_id
                : Topic::query()->findOrFail($v['topicId'])->defaultSubtopic()->id;
            $attrs = [
                'category_id' => Category::idFor($v['category']),
                'class_id' => $isClass ? $v['classId'] : null,
                'entrance_exam_id' => $isClass ? null : $v['examId'],
                'subject_id' => $v['subjectId'],
                'topic_id' => $v['topicId'],
                'subtopic_id' => $subtopicId,
                // The type sent, else the question's own (an edit from an older screen), else single correct.
                'question_type_id' => QuestionType::idFor($v['type'] ?? '') ?: ($question?->question_type_id ?? QuestionType::idFor(QuestionType::SINGLE)),
                'difficulty' => $v['difficulty'],
                'text' => (string) ($v['text'] ?? ''),
                'text_html' => $v['textHtml'] ?? null,
                'text_hi' => filled($v['textHi'] ?? null) ? $v['textHi'] : null,
                'explanation' => (string) ($v['explanation'] ?? ''),
                'explanation_html' => $v['explanationHtml'] ?? null,
                'explanation_hi' => filled($v['explanationHi'] ?? null) ? $v['explanationHi'] : null,
                'marks' => $v['marks'],
                'source' => $v['source'] ?? 'practice',
                'year' => ($v['source'] ?? 'practice') === Question::SOURCE_PYQ ? ($v['year'] ?? null) : null,
            ] + ($byReviewer && $question ? [] : $this->reviewState($v['status'] ?? Question::STATUS_DRAFT, $question));
            // Saved from the rich editor: its images sit inside the HTML (an older separate image was
            // moved into it by the editor), so the separate image columns are cleared. The files stay.
            $isRich = array_key_exists('textHtml', $v);
            if ($isRich) {
                $attrs['image_path'] = null;
            }
            $question ??= new Question(['created_by' => $userId]);
            $question->fill($attrs)->save();
            // Sent for review: it goes to one reviewer (ReviewAssigner).
            if ($assignReview) {
                app(ReviewAssigner::class)->assign($question);
            }

            // correctOption: "B", or every correct option of a multiple-correct question ("AC").
            $correct = str_split((string) AnswerMarker::normalise($v['correctOption'] ?? null));
            // 2 to 6 options, always A, B, C… in order (QuestionRequest checks it). Options removed in the
            // editor (e.g. E and F when it goes from six to four) are deleted.
            $labels = self::labelsIn($v['options'] ?? []);
            $question->options()->whereNotIn('label', $labels)->delete();
            foreach ($labels as $label) {
                $option = [
                    'text' => trim((string) ($v['options'][$label] ?? '')),
                    'text_html' => $v['optionsHtml'][$label] ?? null,
                    'text_hi' => filled($v['optionsHi'][$label] ?? null) ? $v['optionsHi'][$label] : null,
                    'is_correct' => in_array($label, $correct, true),
                ];
                if ($isRich) {
                    $option['image_path'] = null;
                }
                $question->options()->updateOrCreate(['label' => $label], $option);
            }

            return $question->load('options');
        });
    }

    /**
     * The option letters sent ("A", "B", "C"…): the keys of `options`, in order; four when none are sent.
     *
     * @param  array<string, mixed>  $options
     * @return list<string>
     */
    public static function labelsIn(array $options): array
    {
        $labels = array_values(array_filter(Question::OPTION_LABELS, fn ($l) => array_key_exists($l, $options)));

        return $labels ?: Question::labelsFor(4);
    }

    /**
     * Written or edited in the admin panel: nothing goes live without a reviewer. The question is saved as
     * a draft or sent for review ("review"), and stays out of tests until a reviewer publishes it — an
     * edited live question too. A rejected question keeps its reason while it is a draft being fixed.
     *
     * @return array<string, mixed>
     */
    private function reviewState(string $status, ?Question $question): array
    {
        $toReview = $status === Question::STATUS_REVIEW;

        return [
            'status' => $toReview ? Question::STATUS_REVIEW : Question::STATUS_DRAFT,
            'needs_review' => true,
            'submitted_at' => $toReview ? now() : $question?->submitted_at,
            'review_note' => $toReview ? null : $question?->review_note,
        ];
    }

    /** Admin list representation (includes the answer key — admin only). */
    public function present(Question $q): array
    {
        $q->loadMissing(['options', 'subject', 'topic', 'schoolClass', 'entranceExam', 'author:id,name', 'reviewer:id,name', 'assignee:id,name']);

        return [
            'id' => (string) $q->id,
            'category' => $q->class_id ? 'class' : 'entrance',
            'scope' => $q->schoolClass?->name ?? $q->entranceExam?->short_name,
            'classId' => $q->class_id ? (string) $q->class_id : null,
            'examId' => $q->entrance_exam_id ? (string) $q->entrance_exam_id : null,
            'subjectId' => (string) $q->subject_id,
            'topicId' => (string) $q->topic_id,
            'subject' => $q->subject->name,
            'topic' => $q->topic->name,
            'difficulty' => $q->difficulty,
            'text' => $q->text,
            'textHtml' => $q->text_html,
            'imageUrl' => $q->imageUrl(),
            'openReports' => (int) ($q->open_reports_count ?? 0),
            'options' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->text])->all(),
            'optionsHtml' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->text_html])->all(),
            'optionImages' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->imageUrl()])->all(),
            'type' => $q->questionType()->key,
            'multiple' => $q->isMultipleCorrect(),
            // "B", or for multiple correct every correct option: "AC".
            'correctOption' => $q->correctLabels(),
            'explanation' => $q->explanation,
            'explanationHtml' => $q->explanation_html,
            'textHi' => $q->text_hi,
            'optionsHi' => $q->options->mapWithKeys(fn ($o) => [$o->label => $o->text_hi])->all(),
            'explanationHi' => $q->explanation_hi,
            'marks' => $q->marks,
            'status' => $q->status,
            'review' => [
                // false = published by a reviewer and unchanged since, so it can be switched back on directly
                'needed' => (bool) $q->needs_review,
                'note' => $q->review_note,
                'submittedAt' => $q->submitted_at?->toIso8601String(),
                'reviewedAt' => $q->reviewed_at?->toIso8601String(),
                'reviewedBy' => $q->reviewer?->name,
                // The reviewer it was given to (ReviewAssigner).
                'assignedTo' => $q->assignee?->name,
                'author' => $q->author?->name,
            ],
            'source' => $q->source ?? 'practice',
            'year' => $q->year,
            'stats' => ['attempts' => $q->attempts_count, 'correctRate' => $q->attempts_count ? round($q->correct_count / $q->attempts_count, 3) : 0],
            // Used in a test (in a paper or given to a student): only when the list loaded it (Question::withUsage).
            'usage' => array_key_exists('used_in_papers_count', $q->getAttributes()) ? $q->usage() : null,
            'updatedAt' => $q->updated_at->toIso8601String(),
        ];
    }
}
