<?php

namespace App\Http\Requests;

/**
 * Site-wide rules for people's details: every name, mobile number and email the API accepts uses
 * these (sign-up, profile, parent details, Contact us, contact details). Mirrored in
 * frontend/utils/validation.ts.
 *   name   → letters (any language) and single spaces only, no digits or symbols
 *   mobile → Indian mobile: exactly 10 digits starting 6–9 (+91 / 0 prefixes are stripped first)
 *   email  → name@domain.tld
 */
final class SignupRules
{
    /** Letters (any language) and single spaces only — no digits, @ or other symbols. */
    public const NAME = '/^\pL+( \pL+)*$/u';

    /** Exactly 10 digits starting 6–9. */
    public const MOBILE = '/^[6-9]\d{9}$/';

    /** name@domain.tld */
    public const EMAIL = '/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/';

    public const NAME_MESSAGE = 'Use letters and spaces only — no numbers or symbols.';

    public const MOBILE_MESSAGE = 'Enter a valid 10-digit Indian mobile number (digits only, starting with 6–9).';

    public const EMAIL_MESSAGE = 'Enter a valid email, e.g. name@example.com.';

    public const MESSAGES = [
        'name.regex' => self::NAME_MESSAGE,
        'mobile.regex' => self::MOBILE_MESSAGE,
        'email.regex' => self::EMAIL_MESSAGE,
        'email.email' => self::EMAIL_MESSAGE,
    ];

    /**
     * Messages for other field names, e.g. ['parentName' => 'name', 'phone' => 'mobile'].
     *
     * @param  array<string, 'name'|'mobile'|'email'>  $fields
     * @return array<string, string>
     */
    public static function messagesFor(array $fields): array
    {
        $text = ['name' => self::NAME_MESSAGE, 'mobile' => self::MOBILE_MESSAGE, 'email' => self::EMAIL_MESSAGE];
        $messages = [];
        foreach ($fields as $field => $kind) {
            $messages["{$field}.regex"] = $text[$kind];
            if ($kind === 'email') {
                $messages["{$field}.email"] = $text[$kind];
            }
        }

        return $messages;
    }

    /** "Aarav   Sharma " → "Aarav Sharma"; empty → null. */
    public static function cleanName(mixed $value): ?string
    {
        $name = preg_replace('/\s+/u', ' ', trim((string) $value));

        return $name === '' || $name === null ? null : $name;
    }

    /** "+91 98765-43210" / "098765 43210" → "9876543210"; other input is left for the rule to reject; empty → null. */
    public static function cleanMobile(mixed $value): ?string
    {
        $raw = trim((string) $value);
        if ($raw === '') {
            return null;
        }
        $digits = preg_replace('/[\s\-().]/', '', $raw);
        $digits = preg_replace('/^(\+91|0091)/', '', (string) $digits);
        if (strlen((string) $digits) === 12 && str_starts_with((string) $digits, '91')) {
            $digits = substr((string) $digits, 2);
        } elseif (strlen((string) $digits) === 11 && str_starts_with((string) $digits, '0')) {
            $digits = substr((string) $digits, 1);
        }

        return (string) $digits;
    }

    /** Trimmed and lower-case; empty → null. */
    public static function cleanEmail(mixed $value): ?string
    {
        $email = mb_strtolower(trim((string) $value));

        return $email === '' ? null : $email;
    }
}
