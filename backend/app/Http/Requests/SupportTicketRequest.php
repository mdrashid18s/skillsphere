<?php

namespace App\Http\Requests;

use App\Models\SupportTicket;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A student raising a support ticket: what it is about, a short subject and the problem. */
class SupportTicketRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'subject' => is_string($this->subject) ? trim((string) preg_replace('/\s+/u', ' ', $this->subject)) : $this->subject,
            'message' => is_string($this->message) ? trim($this->message) : $this->message,
        ]);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'category' => ['required', Rule::in(SupportTicket::CATEGORIES)],
            'subject' => ['required', 'string', 'min:5', 'max:150'],
            'message' => ['required', 'string', 'min:10', 'max:5000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'category.required' => 'Choose what your problem is about.',
            'subject.required' => 'Write a short subject.',
            'subject.min' => 'Write a little more in the subject (at least 5 characters).',
            'message.required' => 'Describe your problem.',
            'message.min' => 'Describe your problem in a little more detail (at least 10 characters).',
        ];
    }
}
