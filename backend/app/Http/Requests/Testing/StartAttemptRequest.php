<?php

namespace App\Http\Requests\Testing;

use App\Models\Subject;
use App\Models\Subtopic;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StartAttemptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'category' => ['required', 'in:class,entrance'],
            'class_id' => ['required_if:category,class', 'nullable', 'integer', 'exists:classes,id'],
            'board_id' => ['required_if:category,class', 'nullable', 'integer', 'exists:boards,id'],
            'exam_id' => ['required_if:category,entrance', 'nullable', 'integer', 'exists:entrance_exams,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'topic_id' => ['required', 'integer', 'exists:topics,id'],
            'subtopic_id' => ['required', 'integer', 'exists:subtopics,id'],
        ];
    }

    /** The chain class/exam → subject → topic → subtopic must be consistent. */
    public function after(): array
    {
        return [function (Validator $v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $sub = Subtopic::query()->with('topic')->find($this->integer('subtopic_id'));
            if (! $sub || $sub->topic_id !== $this->integer('topic_id') || $sub->topic->subject_id !== $this->integer('subject_id')) {
                $v->errors()->add('subtopic_id', 'This subtopic does not belong to the selected topic and subject.');

                return;
            }
            // The subject must belong to the chosen class / exam (subjects.class_id / subjects.entrance_exam_id).
            $offered = Subject::query()->whereKey($this->integer('subject_id'))->where('is_active', true)
                ->where($this->input('category') === 'class' ? 'class_id' : 'entrance_exam_id', $this->input('category') === 'class' ? $this->integer('class_id') : $this->integer('exam_id'))
                ->exists();
            if (! $offered) {
                $v->errors()->add('subject_id', 'This subject is not offered for the selected class or exam.');
            }
        }];
    }
}
