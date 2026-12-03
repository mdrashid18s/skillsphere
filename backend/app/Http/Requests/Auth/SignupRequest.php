<?php

namespace App\Http\Requests\Auth;

use App\Http\Requests\SignupRules;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/** Sign-up asks only for name, mobile, email and password. */
class SignupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => preg_replace('/\s+/u', ' ', trim((string) $this->input('name'))),
            'email' => strtolower(trim((string) $this->input('email'))),
            'mobile' => SignupRules::cleanMobile($this->input('mobile')) ?? '',
            'previous_email' => $this->filled('previous_email') ? strtolower(trim((string) $this->input('previous_email'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:60', 'regex:'.SignupRules::NAME],
            'mobile' => ['required', 'regex:'.SignupRules::MOBILE],
            // Only verified accounts block re-registration; unverified ones are replaced.
            'email' => ['required', 'email:rfc', 'max:120', 'regex:'.SignupRules::EMAIL, Rule::unique('users', 'email')->whereNotNull('email_verified_at')],
            'password' => ['required', 'string', 'max:72', Password::min(8)->letters()->numbers()],
            'auto_password' => ['sometimes', 'boolean'],
            // Set when the student corrected a wrong email: that unverified sign-up is discarded.
            'previous_email' => ['nullable', 'email:rfc', 'max:120'],
            // A friend's invite code (optional); unknown codes are ignored rather than blocking sign-up.
            'referral_code' => ['nullable', 'string', 'max:16'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return SignupRules::MESSAGES + [
            'email.unique' => 'An account with this email already exists.',
        ];
    }
}
