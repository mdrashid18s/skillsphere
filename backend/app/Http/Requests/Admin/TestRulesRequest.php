<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class TestRulesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:tests.configure
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return [
            'totalQuestions' => ['required', 'integer', 'between:10,200'],
            'durationMinutes' => ['required', 'integer', 'between:10,360'],
            'marksPerQuestion' => ['required', 'integer', 'between:1,10'],
            'negativeMarks' => ['required', 'integer', 'min:0', 'lte:marksPerQuestion'],
            'mockQuestions' => ['sometimes', 'integer', 'between:10,300'],
            'mockMinutes' => ['sometimes', 'integer', 'between:10,360'],
            // Practice test (the whole subject).
            'practiceQuestions' => ['sometimes', 'integer', 'between:5,300'],
            'practiceMinutes' => ['sometimes', 'integer', 'between:5,360'],
            'screenLock' => ['sometimes', 'boolean'],
            'maxWarnings' => ['sometimes', 'integer', 'between:0,10'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'negativeMarks.lte' => 'Negative marks can’t be more than the marks for a correct answer.',
        ];
    }
}
