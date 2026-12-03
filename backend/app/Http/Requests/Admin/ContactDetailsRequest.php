<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\SignupRules;
use Illuminate\Foundation\Http\FormRequest;

/** What the public Contact us page shows. Empty fields are hidden on the page. */
class ContactDetailsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:students.manage
    }

    /** Numbers are stored as the 10-digit mobile; the page adds +91. */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'email' => SignupRules::cleanEmail($this->input('email')),
            'phone' => SignupRules::cleanMobile($this->input('phone')),
            'whatsapp' => SignupRules::cleanMobile($this->input('whatsapp')),
        ]);
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return [
            'email' => ['nullable', 'email:rfc', 'max:191', 'regex:'.SignupRules::EMAIL],
            'phone' => ['nullable', 'string', 'regex:'.SignupRules::MOBILE],
            'whatsapp' => ['nullable', 'string', 'regex:'.SignupRules::MOBILE],
            'address' => ['nullable', 'string', 'max:300'],
            'hours' => ['nullable', 'string', 'max:120'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return SignupRules::messagesFor(['email' => 'email', 'phone' => 'mobile', 'whatsapp' => 'mobile']);
    }
}
