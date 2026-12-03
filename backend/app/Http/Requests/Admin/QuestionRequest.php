<?php

namespace App\Http\Requests\Admin;

use App\Models\Topic;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** Accepts the AdminQuestionInput shape from frontend/types/admin.ts (ids instead of names). */
class QuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:questions.manage
    }

    public function rules(): array
    {
        return [
            'category' => ['required', 'in:class,entrance'],
            'classId' => ['required_if:category,class', 'nullable', 'integer', 'exists:classes,id'],
            'examId' => ['required_if:category,entrance', 'nullable', 'integer', 'exists:entrance_exams,id'],
            'subjectId' => ['required', 'integer', 'exists:subjects,id'],
            'topicId' => ['required', 'integer', 'exists:topics,id'],
            'difficulty' => ['required', 'in:easy,medium,hard'],
            'text' => ['required', 'string', 'min:10', 'max:5000'],
            'options' => ['required', 'array:A,B,C,D', 'size:4'],
            // Options with images: their text is optional (the image is uploaded right after saving).
            'optionImages' => ['sometimes', 'boolean'],
            'options.*' => [Rule::requiredIf(! $this->boolean('optionImages')), 'nullable', 'string', 'max:1000'],
            'correctOption' => ['required', 'in:A,B,C,D'],
            'explanation' => ['required', 'string', 'max:5000'],
            'marks' => ['required', 'integer', 'between:1,20'],
            'status' => ['required', 'in:draft,active,retired'],
            'source' => ['nullable', 'in:practice,ncert,mock'],
            // Hindi medium (optional): shown to students who choose Hindi in the test.
            'textHi' => ['nullable', 'string', 'max:5000'],
            'optionsHi' => ['nullable', 'array:A,B,C,D'],
            'optionsHi.*' => ['nullable', 'string', 'max:1000'],
            'explanationHi' => ['nullable', 'string', 'max:5000'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            if (Topic::query()->whereKey($this->integer('topicId'))->value('subject_id') !== $this->integer('subjectId')) {
                $v->errors()->add('topicId', 'This topic does not belong to the selected subject.');
            }
            // Written options must all be different (empty ones are image-only options).
            $texts = collect((array) $this->input('options'))->map(fn ($t) => mb_strtolower(trim((string) $t)))->filter(fn ($t) => $t !== '');
            if ($texts->count() !== $texts->unique()->count()) {
                $v->errors()->add('options', 'The options must all be different.');
            }
        }];
    }
}
