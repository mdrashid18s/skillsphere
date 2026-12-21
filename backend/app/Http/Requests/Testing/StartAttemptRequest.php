<?php

namespace App\Http\Requests\Testing;

use App\Exceptions\ApiException;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\Topic;
use App\Support\Section;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Start a test. Modes:
 *  - topic: one whole topic to strengthen (topic_id);
 *  - practice: the whole subject at a level (easy / medium / hard; medium and hard open after > 75% below);
 *  - pyq: one subject's Previous Year Questions paper (a year; without one, every year mixed).
 * A subtopic sent by an old link is ignored.
 */
class StartAttemptRequest extends FormRequest
{
    public function authorize(): bool
    {
        // On the Classes / Entrance site only that kind of test starts (before anything else is checked).
        if (in_array($this->input('category'), ['class', 'entrance'], true)) {
            Section::ensureAllows($this->user(), $this->input('category') === 'class');
        }

        return true;
    }

    public function mode(): string
    {
        return in_array($this->input('mode'), Test::STARTABLE, true) ? $this->input('mode') : Test::MODE_TOPIC;
    }

    public function rules(): array
    {
        $topic = fn () => $this->mode() === Test::MODE_TOPIC;

        return [
            'category' => ['required', 'in:class,entrance'],
            'mode' => ['nullable', Rule::in(Test::STARTABLE)],
            'year' => ['nullable', 'integer', 'between:1990,2100'],
            // Practice test level: normally not sent, then it is chosen from the student's marks.
            'level' => ['nullable', Rule::in(Test::LEVELS)],
            'class_id' => ['required_if:category,class', 'nullable', 'integer', 'exists:classes,id'],
            'board_id' => ['required_if:category,class', 'nullable', 'integer', 'exists:boards,id'],
            'exam_id' => ['required_if:category,entrance', 'nullable', 'integer', 'exists:entrance_exams,id'],
            // Every test is for one subject; a PYQ paper too (one subject, one year — never all subjects mixed).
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
            unset($selection['topic_id'], $selection['year']);
            // Without a level, the test is set from the student's marks (AttemptService::start).
            $selection['level'] = $this->input('level') ?: null;
            $selection['subtopic_ids'] = Subtopic::query()
                ->whereHas('topic', fn ($q) => $q->where('subject_id', $this->integer('subject_id')))
                ->pluck('id')->all();
            if ($selection['subtopic_ids'] === []) {
                throw new ApiException(422, 'This subject has no topics yet.', 'insufficient_questions');
            }
        } elseif ($selection['mode'] === Test::MODE_PYQ) {
            unset($selection['topic_id'], $selection['level']);
            $selection['subject_id'] = $this->integer('subject_id');
            $selection['year'] = $this->filled('year') ? $this->integer('year') : null;
        }

        return $selection;
    }
}
