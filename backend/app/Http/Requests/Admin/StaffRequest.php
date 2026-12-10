<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\SignupRules;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/** A team member added by the super admin (a reviewer or a content manager) and their access. */
class StaffRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => SignupRules::cleanName($this->input('name')),
            'email' => SignupRules::cleanEmail($this->input('email')),
            'mobile' => SignupRules::cleanMobile($this->input('mobile')),
        ]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:60', 'regex:'.SignupRules::NAME],
            'email' => ['required', 'email:rfc', 'max:120', 'regex:'.SignupRules::EMAIL, Rule::unique('users', 'email')],
            'mobile' => ['required', 'regex:'.SignupRules::MOBILE],
            'role' => ['required', 'string', Rule::exists('staff_roles', 'key')],
            'password' => ['required', 'string', 'max:72', Password::min(8)->letters()->numbers()],
            // { section: [view|add|update|delete] } — see config/permissions.php; leave out to use the role's defaults.
            'access' => ['sometimes', 'array'],
            'access.*' => ['array'],
            'access.*.*' => ['string', Rule::in(config('permissions.actions'))],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return SignupRules::MESSAGES + [
            'name.min' => 'The name must have at least 2 letters.',
            'email.unique' => 'An account with this email already exists.',
            'role.exists' => 'Choose one of the roles.',
        ];
    }
}
