<?php

namespace App\Http\Requests\Admin;

use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Topic;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** Validates create/update of a catalog item; rules depend on the {type} route parameter. */
class CatalogItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:catalog.manage
    }

    public function rules(): array
    {
        $id = $this->route('id');
        $creating = $id === null;

        return match ($this->route('type')) {
            'classes' => [
                'name' => ['required', 'string', 'max:60'],
                'level' => ['required', 'integer', 'between:1,12', Rule::unique('classes', 'level')->ignore($id)],
                'isActive' => ['sometimes', 'boolean'],
            ],
            'boards' => [
                'name' => ['required', 'string', 'max:80', Rule::unique('boards', 'name')->ignore($id)],
                'description' => ['nullable', 'string', 'max:255'],
                'isActive' => ['sometimes', 'boolean'],
            ],
            'exams' => [
                'name' => ['required', 'string', 'max:120'],
                'shortName' => ['required', 'string', 'max:32', Rule::unique('entrance_exams', 'short_name')->ignore($id)],
                'conductedBy' => ['nullable', 'string', 'max:64'],
                'description' => ['nullable', 'string', 'max:255'],
                'isActive' => ['sometimes', 'boolean'],
            ],
            // A subject belongs to one class or one exam, chosen when it is created.
            'subjects' => [
                'name' => ['required', 'string', 'max:80'],
                'category' => [$creating ? 'required' : 'prohibited', 'in:class,entrance'],
                'classId' => [$creating ? 'required_if:category,class' : 'prohibited', 'nullable', 'integer', 'exists:classes,id'],
                'examId' => [$creating ? 'required_if:category,entrance' : 'prohibited', 'nullable', 'integer', 'exists:entrance_exams,id'],
                'icon' => ['sometimes', 'in:atom,flask,sigma,dna,microscope,book'],
                'description' => ['nullable', 'string', 'max:1000'],
                'isActive' => ['sometimes', 'boolean'],
                'displayOrder' => ['nullable', 'integer', 'min:0', 'max:999'],
            ],
            'topics' => [
                'name' => ['required', 'string', 'max:120'],
                'subjectId' => [$creating ? 'required' : 'prohibited', 'integer', 'exists:subjects,id'],
                'description' => ['nullable', 'string', 'max:1000'],
                'isActive' => ['sometimes', 'boolean'],
                'sortOrder' => ['nullable', 'integer', 'min:0', 'max:999'],
            ],
            'subtopics' => [
                'name' => ['required', 'string', 'max:120'],
                'topicId' => [$creating ? 'required' : 'prohibited', 'integer', 'exists:topics,id'],
                'description' => ['nullable', 'string', 'max:1000'],
                'isActive' => ['sometimes', 'boolean'],
                'sortOrder' => ['nullable', 'integer', 'min:0', 'max:999'],
            ],
            default => ['type' => ['required']], // unknown type → validation error
        };
    }

    /** Subject names are unique within their class/exam, topic names within their subject, subtopic names within their topic. */
    public function after(): array
    {
        return [function (Validator $v) {
            if ($v->errors()->isNotEmpty()) {
                return;
            }
            $id = $this->route('id');
            $name = trim((string) $this->input('name'));
            if ($this->route('type') === 'subjects') {
                $owner = $id ? Subject::query()->find($id) : null;
                $classId = $owner ? $owner->class_id : ($this->input('category') === 'class' ? $this->integer('classId') : null);
                $examId = $owner ? $owner->entrance_exam_id : ($this->input('category') === 'entrance' ? $this->integer('examId') : null);
                $dup = Subject::query()->where('class_id', $classId)->where('entrance_exam_id', $examId)->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->when($id, fn ($q) => $q->where('id', '!=', $id))->exists();
                if ($dup) {
                    $v->errors()->add('name', 'This class / exam already has a subject with that name.');
                }
            }
            if ($this->route('type') === 'topics') {
                $subjectId = $id ? Topic::query()->find($id)?->subject_id : $this->integer('subjectId');
                $dup = Topic::query()->where('subject_id', $subjectId)->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->when($id, fn ($q) => $q->where('id', '!=', $id))->exists();
                if ($dup) {
                    $v->errors()->add('name', 'This subject already has a topic with that name.');
                }
            }
            if ($this->route('type') === 'subtopics') {
                $topicId = $id ? Subtopic::query()->find($id)?->topic_id : $this->integer('topicId');
                $dup = Subtopic::query()->where('topic_id', $topicId)->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->when($id, fn ($q) => $q->where('id', '!=', $id))->exists();
                if ($dup) {
                    $v->errors()->add('name', 'This topic already has a subtopic with that name.');
                }
            }
        }];
    }
}
