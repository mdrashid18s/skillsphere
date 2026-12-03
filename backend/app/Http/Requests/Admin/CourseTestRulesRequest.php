<?php

namespace App\Http\Requests\Admin;

use App\Services\Testing\TestRules;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** One course's override. Every field is optional: an empty field uses the global rule. */
class CourseTestRulesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return in_array($this->route('type'), ['class', 'exam'], true); // route is behind permission:tests.configure
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return [
            'totalQuestions' => ['nullable', 'integer', 'between:10,200'],
            'durationMinutes' => ['nullable', 'integer', 'between:10,360'],
            'marksPerQuestion' => ['nullable', 'integer', 'between:1,10'],
            'negativeMarks' => ['nullable', 'integer', 'min:0', 'max:10'],
            'mockQuestions' => ['nullable', 'integer', 'between:10,300'],
            'mockMinutes' => ['nullable', 'integer', 'between:10,360'],
            'practiceQuestions' => ['nullable', 'integer', 'between:5,300'],
            'practiceMinutes' => ['nullable', 'integer', 'between:5,360'],
            'screenLock' => ['nullable', 'boolean'],
            'maxWarnings' => ['nullable', 'integer', 'between:0,10'],
        ];
    }

    /** Negative marks can't be more than the marks for a correct answer (the course's or the global one). */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $global = app(TestRules::class)->get();
                $marks = $this->input('marksPerQuestion') ?? $global['marks_per_question'];
                $negative = $this->input('negativeMarks') ?? $global['negative_marks'];
                if ((int) $negative > (int) $marks) {
                    $validator->errors()->add('negativeMarks', 'Negative marks can’t be more than the marks for a correct answer.');
                }
            },
        ];
    }
}
