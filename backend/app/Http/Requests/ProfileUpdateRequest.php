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
            $clean['mobile'] = SignupRules::cleanMobile($this->input('mobile')) ?? '';
        }
        if ($this->has('city') && $this->input('city') !== null) {
            $clean['city'] = trim((string) $this->input('city'));
        }
        if ($this->has('parentName') && $this->input('parentName') !== null) {
            $clean['parentName'] = preg_replace('/\s+/u', ' ', trim((string) $this->input('parentName'))) ?: null;
        }
        if ($this->has('parentMobile') && $this->input('parentMobile') !== null) {
            $clean['parentMobile'] = SignupRules::cleanMobile($this->input('parentMobile'));
        }
        if ($this->has('parentEmail') && $this->input('parentEmail') !== null) {
            $clean['parentEmail'] = mb_strtolower(trim((string) $this->input('parentEmail'))) ?: null;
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
            'subjectLevels' => ['sometimes', 'nullable', 'array'],
            'subjectLevels.*' => ['required', 'string', 'in:weak,average,expert'],
            'city' => ['sometimes', 'nullable', 'string', 'max:120', 'regex:/^\pL+([ .-]\pL+)*\.?$/u'],
            // No future dates and nothing in the last 2 years.
            'notifyResults' => ['sometimes', 'boolean'],
            'notifyWeekly' => ['sometimes', 'boolean'],
            'notifyStreak' => ['sometimes', 'boolean'],
            'dateOfBirth' => ['sometimes', 'nullable', 'date_format:Y-m-d', 'after_or_equal:1940-01-01', 'before_or_equal:'.now()->subYears(2)->toDateString()],
            // Parent / guardian: the admin sends the progress report to this WhatsApp number.
            'parentName' => ['sometimes', 'nullable', 'string', 'max:120', 'regex:'.SignupRules::NAME],
            'parentMobile' => ['sometimes', 'nullable', 'regex:'.SignupRules::MOBILE],
            'parentEmail' => ['sometimes', 'nullable', 'email:rfc', 'max:255', 'regex:'.SignupRules::EMAIL],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return SignupRules::MESSAGES + [
            'city.regex' => 'Use letters only — no numbers or symbols.',
            'parentName.regex' => 'Use letters and spaces only.',
            'parentMobile.regex' => 'Enter your parent’s 10-digit WhatsApp number (digits only, starting with 6–9).',
            'parentEmail.email' => SignupRules::EMAIL_MESSAGE,
            'parentEmail.regex' => SignupRules::EMAIL_MESSAGE,
            'dateOfBirth.before_or_equal' => 'Date of birth can’t be in the future or within the last 2 years.',
            'dateOfBirth.after_or_equal' => 'Enter a valid date of birth.',
            'dateOfBirth.date_format' => 'Enter a valid date.',
        ];
    }
}
