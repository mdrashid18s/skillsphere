<?php

namespace App\Http\Requests\Admin;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** "Publish": an optional note from the reviewer (why it is fine, what was checked); kept in the Reviewer Log. */
class PublishQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $note = trim((string) preg_replace('/[ \t]+/u', ' ', (string) $this->input('note')));
        $this->merge(['note' => $note === '' ? null : $note]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return ['note' => ['nullable', 'string', 'max:1000']];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['note.max' => 'Keep the note under 1,000 characters.'];
    }
}
