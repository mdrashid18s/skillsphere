<?php

namespace App\Support;

use App\Models\Question;

/**
 * What a reviewer changed in a question, for the Reviewer Log.
 *
 * snapshot() takes the question as it is (every field a reviewer can change); diff() compares two
 * snapshots and returns only the fields that changed, with their value before and after. Rich fields
 * (question, options, explanation) keep both the plain text and the editor's HTML (pictures, maths),
 * so the log can show them as the student sees them.
 */
class QuestionChanges
{
    /** @var array<string, string> field => label, in the order shown */
    public const FIELDS = [
        'course' => 'Course',
        'subject' => 'Subject',
        'topic' => 'Topic',
        'type' => 'Question type',
        'difficulty' => 'Difficulty',
        'marks' => 'Marks',
        'source' => 'Source',
        'year' => 'Year',
        'question' => 'Question',
        'question_hi' => 'Question (Hindi)',
        'option_count' => 'Number of options',
        'option_A' => 'Option A',
        'option_B' => 'Option B',
        'option_C' => 'Option C',
        'option_D' => 'Option D',
        'option_E' => 'Option E',
        'option_F' => 'Option F',
        'option_A_hi' => 'Option A (Hindi)',
        'option_B_hi' => 'Option B (Hindi)',
        'option_C_hi' => 'Option C (Hindi)',
        'option_D_hi' => 'Option D (Hindi)',
        'option_E_hi' => 'Option E (Hindi)',
        'option_F_hi' => 'Option F (Hindi)',
        'correct' => 'Correct answer',
        'explanation' => 'Explanation',
        'explanation_hi' => 'Explanation (Hindi)',
    ];

    /**
     * @return array<string, string|array{text: string, html: string|null}|null>
     */
    public static function snapshot(Question $question): array
    {
        $question->unsetRelations()->load(['options', 'subject', 'topic', 'schoolClass', 'entranceExam']);
        $options = $question->options->keyBy('label');
        $rich = fn (?string $text, ?string $html) => filled($text) || filled($html) ? ['text' => (string) $text, 'html' => filled($html) ? $html : null] : null;

        $snapshot = [
            'course' => $question->schoolClass?->name ?? $question->entranceExam?->short_name,
            'subject' => $question->subject?->name,
            'topic' => $question->topic?->name,
            'type' => $question->questionType()->short_name ?? $question->questionType()->name,
            'difficulty' => $question->difficulty ? ucfirst((string) $question->difficulty) : null,
            'marks' => $question->marks !== null ? (string) $question->marks : null,
            'source' => $question->source ? ucfirst((string) $question->source) : null,
            'year' => $question->year ? (string) $question->year : null,
            'question' => $rich($question->text, $question->text_html),
            'question_hi' => $question->text_hi,
            'option_count' => (string) $options->count(),
        ];
        foreach (Question::OPTION_LABELS as $label) {
            $snapshot["option_{$label}"] = $rich($options->get($label)?->text, $options->get($label)?->text_html);
        }
        foreach (Question::OPTION_LABELS as $label) {
            $snapshot["option_{$label}_hi"] = $options->get($label)?->text_hi;
        }

        return $snapshot + [
            'correct' => $question->correctLabels(),
            'explanation' => $rich($question->explanation, $question->explanation_html),
            'explanation_hi' => $question->explanation_hi,
        ];
    }

    /**
     * The fields that differ between two snapshots.
     *
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @return list<array{field: string, label: string, before: mixed, after: mixed}>
     */
    public static function diff(array $before, array $after): array
    {
        $changes = [];
        foreach (self::FIELDS as $field => $label) {
            $old = $before[$field] ?? null;
            $new = $after[$field] ?? null;
            if (self::comparable($old) !== self::comparable($new)) {
                $changes[] = ['field' => $field, 'label' => $label, 'before' => $old, 'after' => $new];
            }
        }

        return $changes;
    }

    /** The question as it was, for a deleted question (every filled field as "before"). */
    public static function removed(array $snapshot): array
    {
        return self::diff($snapshot, []);
    }

    /**
     * What counts for a change: the words, the pictures and the maths. Whitespace and the editor's own
     * re-wrapping (a plain question saved again from the rich editor gets <p> tags) don't count.
     */
    private static function comparable(mixed $value): string
    {
        $extras = '';
        if (is_array($value)) {
            $html = (string) ($value['html'] ?? '');
            preg_match_all('/\b(?:src|data-latex)\s*=\s*"([^"]*)"/i', $html, $found);
            $extras = implode('|', $found[1]);
            $value = $html !== '' ? html_entity_decode(strip_tags(preg_replace('/<(br|\/p|\/div|\/li)\b[^>]*>/i', ' ', $html) ?? ''), ENT_QUOTES | ENT_HTML5) : ($value['text'] ?? '');
        }
        $text = preg_replace('/\s+/u', ' ', trim(str_replace("\u{00A0}", ' ', (string) $value))) ?? '';

        return $extras === '' ? $text : $text.'#'.$extras;
    }
}
