<?php

namespace App\Http\Requests;

/** Shared field rules for sign-up and profile updates (mirrored in frontend/utils/validation.ts). */
final class SignupRules
{
    /** Letters (any language) and single spaces only — no digits, @ or other symbols. */
    public const NAME = '/^\pL+( \pL+)*$/u';

    /** Exactly 10 digits starting 6–9. */
    public const MOBILE = '/^[6-9]\d{9}$/';

    /** name@domain.tld */
    public const EMAIL = '/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/';

    public const MESSAGES = [
        'name.regex' => 'Use letters and spaces only — no numbers or symbols.',
        'mobile.regex' => 'Enter a valid 10-digit mobile number (digits only, starting with 6–9).',
        'email.regex' => 'Enter a valid email, e.g. name@example.com.',
    ];
}
