<?php

namespace App\Services\Authentication;

use App\Exceptions\ApiException;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;

/**
 * Time-based one-time codes (RFC 6238, the 6 digits shown by Google Authenticator, Microsoft
 * Authenticator, Authy …) for staff accounts.
 *
 *  setup()   → new secret + otpauth:// link for the QR code (not active yet)
 *  confirm() → first correct code turns 2-step sign-in on
 *  verify()  → checks a code at sign-in (±30 s clock drift, each code usable once)
 */
class TwoFactorService
{
    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function enabled(User $user): bool
    {
        return $user->two_factor_secret !== null && $user->two_factor_confirmed_at !== null;
    }

    /** @return array{secret: string, otpauthUrl: string} */
    public function setup(User $user): array
    {
        if ($this->enabled($user)) {
            throw new ApiException(409, '2-step sign-in is already on. Turn it off first to set up a new phone.', 'two_factor_enabled');
        }
        $secret = $this->newSecret();
        $user->forceFill(['two_factor_secret' => Crypt::encryptString($secret), 'two_factor_confirmed_at' => null])->save();

        $label = rawurlencode(config('app.name').':'.$user->email);

        return [
            'secret' => $secret,
            'otpauthUrl' => "otpauth://totp/{$label}?secret={$secret}&issuer=".rawurlencode((string) config('app.name')).'&digits=6&period=30',
        ];
    }

    public function confirm(User $user, string $code): void
    {
        if ($user->two_factor_secret === null) {
            throw new ApiException(409, 'Start the set-up first.', 'two_factor_not_started');
        }
        $this->assertValid($user, $code);
        $user->forceFill(['two_factor_confirmed_at' => now()])->save();
    }

    public function disable(User $user): void
    {
        $user->forceFill(['two_factor_secret' => null, 'two_factor_confirmed_at' => null])->save();
    }

    /** Throws 422 when the code is wrong or was already used. */
    public function assertValid(User $user, string $code): void
    {
        $secret = Crypt::decryptString((string) $user->two_factor_secret);
        $code = preg_replace('/\D/', '', $code);
        $step = intdiv(now()->getTimestamp(), 30);

        foreach ([0, -1, 1] as $drift) {
            if (strlen($code) === 6 && hash_equals($this->codeAt($secret, $step + $drift), $code)) {
                // A code can be used once (stops replay of a code someone saw over the shoulder).
                if (! Cache::add("2fa-used:{$user->id}:".($step + $drift), true, 120)) {
                    break;
                }

                return;
            }
        }

        throw new ApiException(422, 'That code is not right. Use the current 6-digit code from your authenticator app.', 'two_factor_invalid', ['code' => ['That code is not right.']]);
    }

    public function codeAt(string $base32Secret, int $step): string
    {
        $hash = hash_hmac('sha1', pack('N*', 0, $step), $this->decode($base32Secret), true);
        $offset = ord($hash[19]) & 0x0F;
        $value = ((ord($hash[$offset]) & 0x7F) << 24) | (ord($hash[$offset + 1]) << 16) | (ord($hash[$offset + 2]) << 8) | ord($hash[$offset + 3]);

        return str_pad((string) ($value % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    private function newSecret(): string
    {
        $secret = '';
        foreach (str_split(random_bytes(20)) as $byte) {
            $secret .= self::ALPHABET[ord($byte) & 31];
        }

        return $secret;
    }

    private function decode(string $base32): string
    {
        $bits = '';
        foreach (str_split(strtoupper(rtrim($base32, '='))) as $char) {
            $bits .= str_pad(decbin(strpos(self::ALPHABET, $char)), 5, '0', STR_PAD_LEFT);
        }

        return implode('', array_map(fn ($b) => chr(bindec($b)), str_split(substr($bits, 0, intdiv(strlen($bits), 8) * 8), 8)));
    }
}
