<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** A reply in a support ticket's conversation (from the student or the support team). */
class SupportReplyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['body' => is_string($this->body) ? trim($this->body) : $this->body]);
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return ['body' => ['required', 'string', 'max:5000']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['body.required' => 'Write a message first.'];
    }
}
