<?php

namespace App\Services\Authentication;

use App\Exceptions\ApiException;
use App\Models\EmailVerification;
use App\Models\User;
use App\Notifications\EmailOtpNotification;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One-time email codes. The same table serves two purposes: "verify" (sign-up email check)
 * and "reset" (forgot password). Only a hash of each code is stored.
 */
class OtpService
{
    public const VERIFY = 'verify';

    public const RESET = 'reset';

    /** The last code issued by this instance (only exposed when testing.otp.show_on_screen is on). */
    private ?string $lastCode = null;

    /** The code to show on screen while email is not set up, otherwise null. */
    public function codeForScreen(): ?string
    {
        return config('testing.otp.show_on_screen') ? $this->lastCode : null;
    }

    /** Create (or replace) the pending code for a user and email it. Returns seconds until resend. */
    public function issue(User $user, string $purpose = self::VERIFY): int
    {
        $cfg = config('testing.otp');
        $code = str_pad((string) random_int(0, 10 ** $cfg['length'] - 1), $cfg['length'], '0', STR_PAD_LEFT);

        EmailVerification::query()->where('user_id', $user->id)->where('purpose', $purpose)->whereNull('verified_at')->delete();
        EmailVerification::query()->create([
            'user_id' => $user->id,
            'email' => $user->email,
            'purpose' => $purpose,
            'code_hash' => Hash::make($code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes($cfg['ttl_minutes']),
            'resend_available_at' => now()->addSeconds($cfg['resend_cooldown_seconds']),
        ]);

        $this->lastCode = $code;
        try {
            // Sent at once, not queued: a code must arrive even if the queue worker is not running.
            $user->notifyNow(new EmailOtpNotification($code, $cfg['ttl_minutes'], $purpose));
        } catch (Throwable $e) {
            Log::error('OTP email failed', ['user' => $user->id, 'error' => $e->getMessage()]);
            // While codes are shown on screen the student can still continue; otherwise say so clearly.
            if (! config('testing.otp.show_on_screen')) {
                throw new ApiException(503, "We couldn't send the email right now. Please try again in a minute.", 'mail_failed');
            }
        }

        return $cfg['resend_cooldown_seconds'];
    }

    public function resend(User $user, string $purpose = self::VERIFY): int
    {
        $pending = $this->pending($user, $purpose);
        if ($pending && $pending->resend_available_at->isFuture()) {
            $wait = (int) ceil(now()->diffInSeconds($pending->resend_available_at, true));
            throw new ApiException(429, "Please wait {$wait}s before requesting another code.", 'otp_throttled');
        }

        return $this->issue($user, $purpose);
    }

    /** Verify a code; throws on any failure. */
    public function verify(User $user, string $code, string $purpose = self::VERIFY): void
    {
        $pending = $this->pending($user, $purpose);
        $max = config('testing.otp.max_attempts');

        if (! $pending) {
            throw new ApiException(410, 'No pending code. Please request a new one.', 'otp_missing');
        }
        if ($pending->expires_at->isPast()) {
            throw new ApiException(410, 'This code has expired. Request a new one.', 'otp_expired');
        }
        if ($pending->attempts >= $max) {
            throw new ApiException(429, 'Too many attempts. Request a new code.', 'otp_locked');
        }
        if (! Hash::check($code, $pending->code_hash)) {
            $pending->increment('attempts');
            $left = $max - $pending->attempts;
            throw new ApiException(422, "Incorrect code. {$left} attempts left.", 'otp_invalid', ['code' => ["Incorrect code. {$left} attempts left."]]);
        }

        $pending->update(['verified_at' => now()]);
    }

    private function pending(User $user, string $purpose): ?EmailVerification
    {
        return EmailVerification::query()->where('user_id', $user->id)->where('purpose', $purpose)->whereNull('verified_at')->latest('id')->first();
    }
}
