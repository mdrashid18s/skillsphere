<?php

namespace App\Http\Requests\Admin;

use App\Models\Subtopic;
use Illuminate\Foundation\Http\FormRequest;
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
            'subtopicId' => ['required', 'integer', 'exists:subtopics,id'],
            'difficulty' => ['required', 'in:easy,medium,hard'],
            'text' => ['required', 'string', 'min:10', 'max:5000'],
            'options' => ['required', 'array:A,B,C,D', 'size:4'],
            'options.*' => ['required', 'string', 'max:1000', 'distinct:ignore_case'],
            'correctOption' => ['required', 'in:A,B,C,D'],
            'explanation' => ['required', 'string', 'max:5000'],
            'marks' => ['required', 'integer', 'between:1,20'],
            'status' => ['required', 'in:draft,active,retired'],
            'source' => ['nullable', 'in:practice,pyq,ncert,mock'],
            'year' => ['nullable', 'required_if:source,pyq', 'integer', 'between:1990,2100'],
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
            $sub = Subtopic::query()->with('topic')->find($this->integer('subtopicId'));
            if ($sub?->topic_id !== $this->integer('topicId') || $sub?->topic->subject_id !== $this->integer('subjectId')) {
                $v->errors()->add('subtopicId', 'Subtopic, topic and subject do not match.');
            }
        }];
    }
}
