<?php

namespace App\Http\Requests\Admin;

use App\Models\Question;
use App\Models\QuestionType;
use App\Models\Subject;
use App\Models\Topic;
use App\Services\Scoring\AnswerMarker;
use App\Support\HtmlSanitizer;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Accepts the AdminQuestionInput shape from frontend/types/admin.ts (ids instead of names).
 *
 * The full-page editor sends rich text (textHtml, optionsHtml, explanationHtml). It is cleaned here and
 * the plain text / options / explanation are filled from it, so search, CSV and older screens keep working.
 */
class QuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:questions.manage
    }

    /**
     * The option letters this question has: the keys sent (2 to 6 of A–F). Checked in after(): they must be
     * A, B, C… in order with no gaps.
     *
     * @return list<string>
     */
    private function labels(): array
    {
        $sent = array_merge(array_keys((array) $this->input('options', [])), array_keys((array) $this->input('optionsHtml', [])));

        return array_values(array_filter(Question::OPTION_LABELS, fn ($l) => in_array($l, $sent, true))) ?: Question::labelsFor(4);
    }

    protected function prepareForValidation(): void
    {
        $html = app(HtmlSanitizer::class);
        $merge = [];

        if ($this->has('textHtml')) {
            $merge['textHtml'] = $html->clean($this->stringOrNull('textHtml'));
            $merge['text'] = $html->toPlainText($merge['textHtml']);
        }
        if (is_array($this->input('optionsHtml'))) {
            $options = [];
            foreach ($this->labels() as $label) {
                $merge['optionsHtml'][$label] = $html->clean($this->stringOrNull("optionsHtml.{$label}"));
                $options[$label] = $html->toPlainText($merge['optionsHtml'][$label]);
            }
            $merge['options'] = $options;
        }
        if ($this->has('explanationHtml')) {
            $merge['explanationHtml'] = $html->clean($this->stringOrNull('explanationHtml'));
            $merge['explanation'] = $html->toPlainText($merge['explanationHtml']);
        }

        $this->merge($merge);
    }

    public function rules(): array
    {
        $html = app(HtmlSanitizer::class);
        $questionHasImage = $html->images($this->input('textHtml')) !== [];

        $rules = [
            'category' => ['required', 'in:class,entrance'],
            'classId' => ['required_if:category,class', 'nullable', 'integer', 'exists:classes,id'],
            'examId' => ['required_if:category,entrance', 'nullable', 'integer', 'exists:entrance_exams,id'],
            'subjectId' => ['required', 'integer', 'exists:subjects,id'],
            'topicId' => ['required', 'integer', 'exists:topics,id'],
            'difficulty' => ['required', 'in:easy,medium,hard'],
            // A question with a picture may have only a short line of text ("Name the part marked X.").
            'text' => [Rule::requiredIf(! $questionHasImage), 'nullable', 'string', $questionHasImage ? 'min:1' : 'min:10', 'max:5000'],
            'textHtml' => ['nullable', 'string', 'max:100000'],
            // 2 to 6 options, A–F (which ones, and that they have no gaps, is checked in after()).
            'options' => ['required', 'array:'.implode(',', Question::OPTION_LABELS), 'min:'.Question::MIN_OPTIONS, 'max:'.Question::MAX_OPTIONS],
            // Options with images: their text is optional (the old form uploads the image right after saving).
            'optionImages' => ['sometimes', 'boolean'],
            'optionsHtml' => ['nullable', 'array:'.implode(',', Question::OPTION_LABELS)],
            'optionsHtml.*' => ['nullable', 'string', 'max:30000'],
            // Single correct: one letter. Multiple correct: every correct letter, e.g. "AC" (checked against the type below).
            'type' => ['sometimes', 'string', Rule::exists('question_types', 'key')],
            'correctOption' => ['required', 'string', 'regex:/^[A-F]{1,6}$/'],
            'explanation' => ['nullable', 'string', 'max:5000'],
            'explanationHtml' => ['nullable', 'string', 'max:100000'],
            'marks' => ['required', 'integer', 'between:1,20'],
            // Saved as a draft or sent for review; only a reviewer publishes (QuestionReviewController).
            'status' => ['required', 'in:draft,review'],
            'source' => ['nullable', Rule::in(Question::SOURCES)],
            'year' => ['nullable', 'integer', 'between:1990,2100'],
            // Hindi medium (optional): shown to students who choose Hindi in the test.
            'textHi' => ['nullable', 'string', 'max:5000'],
            'optionsHi' => ['nullable', 'array:'.implode(',', Question::OPTION_LABELS)],
            'optionsHi.*' => ['nullable', 'string', 'max:1000'],
            'explanationHi' => ['nullable', 'string', 'max:5000'],
        ];
        foreach ($this->labels() as $label) {
            $optionHasImage = $html->images($this->input("optionsHtml.{$label}")) !== [];
            $rules["options.{$label}"] = [Rule::requiredIf(! $this->boolean('optionImages') && ! $optionHasImage), 'nullable', 'string', 'max:1000'];
        }

        return $rules;
    }

    public function messages(): array
    {
        return [
            'text.required' => 'Write the question, or add an image to it.',
            'text.min' => 'The question must be at least :min characters long.',
            'options.*.required' => ':Attribute needs text or an image.',
            'options.min' => 'A question needs at least :min options.',
            'options.max' => 'A question can have at most :max options.',
        ];
    }

    public function attributes(): array
    {
        return collect(Question::OPTION_LABELS)->mapWithKeys(fn ($l) => ["options.{$l}" => "option {$l}"])->all();
    }

    public function after(): array
    {
        return [function (Validator $v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $subject = Subject::query()->find($this->integer('subjectId'));
            $ownerMatches = $subject && ($this->input('category') === 'class'
                ? (int) $subject->class_id === $this->integer('classId')
                : (int) $subject->entrance_exam_id === $this->integer('examId'));
            if (! $ownerMatches) {
                $v->errors()->add('subjectId', 'This subject does not belong to the selected class or exam.');
            }
            if (Topic::query()->whereKey($this->integer('topicId'))->value('subject_id') !== $this->integer('subjectId')) {
                $v->errors()->add('topicId', 'This topic does not belong to the selected subject.');
            }
            // The options are A, B, C… in order: no gaps (A, B, D is not allowed).
            $labels = $this->labels();
            if ($labels !== Question::labelsFor(count($labels)) || count(array_keys((array) $this->input('options'))) !== count($labels)) {
                $v->errors()->add('options', 'The options must be A, B, C… in order, with no letter missing.');

                return;
            }
            $question = $this->route('question');
            // Students' past answers refer to a used question's options, so their number can't change.
            if ($question instanceof Question && count($labels) !== $question->options()->count() && $question->isUsedInTests()) {
                $v->errors()->add('options', "This question has already been used in a test, so it must keep its {$question->options()->count()} options. To use a different number of options, add it as a new question.");

                return;
            }
            // How many options may be correct comes from the question type (an edit without a type keeps the question's own).
            $type = QuestionType::findByKey($this->input('type'))
                ?? ($question instanceof Question ? $question->questionType() : QuestionType::single());
            $correct = (string) AnswerMarker::normalise($this->input('correctOption'));
            $count = strlen($correct);
            // A multiple-correct question can't have more correct options than it has options.
            $maxCorrect = min($type->max_correct, count($labels));
            if ($count !== strlen((string) $this->input('correctOption'))) {
                $v->errors()->add('correctOption', 'Each correct option can be chosen only once.');
            } elseif (array_diff(str_split($correct), $labels) !== []) {
                $v->errors()->add('correctOption', 'The correct answer must be one of this question\'s options ('.implode(', ', $labels).').');
            } elseif ($count < $type->min_correct || $count > $maxCorrect) {
                $v->errors()->add('correctOption', $type->isMultiple()
                    ? "Tick {$type->min_correct} to {$maxCorrect} correct options for a {$type->short_name} question."
                    : 'Choose exactly one correct option.');
            } elseif ($this->has('type') && ! $type->is_active && (! $question instanceof Question || (int) $question->question_type_id !== (int) $type->id)) {
                $v->errors()->add('type', "{$type->name} questions are switched off in Settings → Question Types.");
            }
            // Options must all be different: the same text with the same image(s) counts as a repeat.
            // Empty ones are image-only options of the old form, filled in after saving.
            $html = app(HtmlSanitizer::class);
            $keys = collect($labels)
                ->map(fn ($l) => mb_strtolower(trim((string) $this->input("options.{$l}"))).'|'.implode(',', $html->images($this->input("optionsHtml.{$l}"))))
                ->reject(fn ($k) => $k === '|');
            if ($keys->count() !== $keys->unique()->count()) {
                $v->errors()->add('options', 'The options must all be different.');
            }
        }];
    }

    private function stringOrNull(string $key): ?string
    {
        $value = $this->input($key);

        return is_string($value) ? $value : null;
    }
}
