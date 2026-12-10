<?php

namespace App\Http\Requests\Testing;

use Illuminate\Foundation\Http\FormRequest;

class SaveAnswerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->route('attempt')?->user_id === $this->user()?->id;
    }

    public function rules(): array
    {
        return [
            // One key ("B"), or for a multiple-correct question every key ticked ("AC"). A question has 2 to 6
            // options (A–F); checked against the question's own options and type when saved.
            'selected_option' => ['present', 'nullable', 'string', 'regex:/^[A-F]{1,6}$/'],
            'marked_for_review' => ['required', 'boolean'],
            'time_spent' => ['required', 'integer', 'min:0', 'max:86400'],
            // When the answer was chosen (server-clock estimate); used only for answers synced after an offline spell.
            'answered_at' => ['nullable', 'date'],
        ];
    }
}
