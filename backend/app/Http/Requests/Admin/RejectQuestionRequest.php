<?php

namespace App\Http\Requests\Admin;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** "Not publish": the reviewer must say what is wrong with the question, so the writer can fix it. */
class RejectQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['reason' => trim((string) preg_replace('/[ \t]+/u', ' ', (string) $this->input('reason')))]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return ['reason' => ['required', 'string', 'min:10', 'max:1000']];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'reason.required' => 'Write why this question is not being published.',
            'reason.min' => 'Write a little more (at least 10 characters) so the writer knows what to fix.',
            'reason.max' => 'Keep the reason under 1,000 characters.',
        ];
    }
}
