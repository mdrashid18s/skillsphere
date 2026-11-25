<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ProfileUpdateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $clean = [];
        if ($this->has('name')) {
            $clean['name'] = preg_replace('/\s+/u', ' ', trim((string) $this->input('name')));
        }
        if ($this->has('mobile')) {
            $clean['mobile'] = preg_replace('/^\+91|[\s-]/', '', (string) $this->input('mobile'));
        }
        if ($this->has('city') && $this->input('city') !== null) {
            $clean['city'] = trim((string) $this->input('city'));
        }
        $this->merge($clean);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'min:2', 'max:60', 'regex:'.SignupRules::NAME],
            'mobile' => ['sometimes', 'regex:'.SignupRules::MOBILE],
            'currentClass' => ['sometimes', 'nullable', 'integer', 'between:1,12'],
            'board' => ['sometimes', 'nullable', 'string', 'max:64'],
            'targetExam' => ['sometimes', 'nullable', 'string', 'max:64'],
            'city' => ['sometimes', 'nullable', 'string', 'max:120', 'regex:/^\pL+([ .-]\pL+)*\.?$/u'],
            // No future dates and nothing in the last 2 years.
            'notifyResults' => ['sometimes', 'boolean'],
            'notifyWeekly' => ['sometimes', 'boolean'],
            'dateOfBirth' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:1940-01-01', 'before_or_equal:'.now()->subYears(2)->toDateString()],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return SignupRules::MESSAGES + [
            'city.regex' => 'Use letters only — no numbers or symbols.',
            'dateOfBirth.before_or_equal' => 'Date of birth can’t be in the future or within the last 2 years.',
            'dateOfBirth.after_or_equal' => 'Enter a valid date of birth.',
            'dateOfBirth.date_format' => 'Enter a valid date.',
        ];
    }
}
