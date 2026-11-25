<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class TestRulesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:tests.configure
    }

    public function rules(): array
    {
        return [
            'totalQuestions' => ['required', 'integer', 'between:10,100'],
            'durationMinutes' => ['required', 'integer', 'between:10,240'],
            'marksPerQuestion' => ['required', 'integer', 'between:1,10'],
            'negativeMarks' => ['required', 'integer', 'min:0', 'lte:marksPerQuestion'],
        ];
    }

    public function messages(): array
    {
        return ['negativeMarks.lte' => 'Negative marks can’t be more than the marks for a correct answer.'];
    }
}
