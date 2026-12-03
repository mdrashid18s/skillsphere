<?php

namespace App\Http\Requests\Testing;

use App\Exceptions\ApiException;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\Topic;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Start a test. Two kinds, both without subtopics:
 *  - topic: one whole topic to strengthen (topic_id);
 *  - practice: the whole subject.
 * A subtopic sent by an old link is ignored.
 */
class StartAttemptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function mode(): string
    {
        return $this->input('mode') === Test::MODE_PRACTICE ? Test::MODE_PRACTICE : Test::MODE_TOPIC;
    }

    public function rules(): array
    {
        $topic = fn () => $this->mode() === Test::MODE_TOPIC;

        return [
            'category' => ['required', 'in:class,entrance'],
            'mode' => ['nullable', Rule::in(Test::STARTABLE)],
            'class_id' => ['required_if:category,class', 'nullable', 'integer', 'exists:classes,id'],
            'board_id' => ['required_if:category,class', 'nullable', 'integer', 'exists:boards,id'],
            'exam_id' => ['required_if:category,entrance', 'nullable', 'integer', 'exists:entrance_exams,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'topic_id' => [Rule::requiredIf($topic), 'nullable', 'integer', 'exists:topics,id'],
        ];
    }

    /** The chain class/exam → subject → topic must be consistent. */
    public function after(): array
    {
        return [function (Validator $v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $subjectId = $this->integer('subject_id');

            if ($this->mode() === Test::MODE_TOPIC) {
                $topic = Topic::query()->find($this->integer('topic_id'));
                if (! $topic || $topic->subject_id !== $subjectId) {
                    $v->errors()->add('topic_id', 'This topic does not belong to the selected subject.');

                    return;
                }
            }

            // The subject must belong to the chosen class / exam (subjects.class_id / subjects.entrance_exam_id).
            $offered = Subject::query()->whereKey($subjectId)->where('is_active', true)
                ->where($this->input('category') === 'class' ? 'class_id' : 'entrance_exam_id', $this->input('category') === 'class' ? $this->integer('class_id') : $this->integer('exam_id'))
                ->exists();
            if (! $offered) {
                $v->errors()->add('subject_id', 'This subject is not offered for the selected class or exam.');
            }
        }];
    }

    /**
     * The validated selection with the mode filled in. A practice test covers the whole subject
     * (internally: every hidden group of its topics).
     *
     * @return array<string, mixed>
     */
    public function selection(): array
    {
        $selection = $this->validated() + ['mode' => $this->mode()];
        if ($selection['mode'] === Test::MODE_PRACTICE) {
            unset($selection['topic_id']);
            $selection['subtopic_ids'] = Subtopic::query()
                ->whereHas('topic', fn ($q) => $q->where('subject_id', $this->integer('subject_id')))
                ->pluck('id')->all();
            if ($selection['subtopic_ids'] === []) {
                throw new ApiException(422, 'This subject has no topics yet.', 'insufficient_questions');
            }
        }

        return $selection;
    }
}
