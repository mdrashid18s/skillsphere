<?php

namespace App\Http\Requests;

use App\Models\ContactMessage;
use App\Services\Security\CaptchaService;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Contact us form (public; guests and signed-in students). */
class ContactMessageRequest extends FormRequest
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
            'phone' => SignupRules::cleanMobile($this->input('phone')),
        ]);
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:120', 'regex:'.SignupRules::NAME],
            'email' => ['required', 'email:rfc', 'max:191', 'regex:'.SignupRules::EMAIL],
            'phone' => ['nullable', 'string', 'regex:'.SignupRules::MOBILE],
            'topic' => ['required', Rule::in(ContactMessage::TOPICS)],
            'message' => ['required', 'string', 'min:10', 'max:3000'],
            // Honeypot: real people never see or fill this field.
            'website' => ['prohibited'],
            'captchaToken' => ['required', 'string', 'max:64'],
            'captcha' => ['required', 'string', 'max:12'],
        ];
    }

    /**
     * The security code is checked last, only when everything else is valid, so a typo in another
     * field doesn't use up the picture. Each picture can be checked once.
     *
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }
                if (! app(CaptchaService::class)->verify($this->input('captchaToken'), $this->input('captcha'))) {
                    $validator->errors()->add('captcha', 'The security code didn’t match. Please type the new code.');
                }
            },
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            ...SignupRules::messagesFor(['name' => 'name', 'email' => 'email', 'phone' => 'mobile']),
            'message.min' => 'Please write a little more so we can help (at least 10 characters).',
            'captcha.required' => 'Type the code shown in the picture.',
            'captchaToken.required' => 'Please reload the security code.',
        ];
    }
}
