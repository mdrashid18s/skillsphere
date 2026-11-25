<?php

namespace App\Http\Controllers\Auth;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SessionResource;
use App\Models\User;
use App\Services\Authentication\RegistrationService;
use App\Services\Authentication\TwoFactorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Throwable;

/** 2-step sign-in for the super admin and staff (authenticator app). */
class TwoFactorController extends Controller
{
    /** A sign-in challenge is valid for 5 minutes. */
    private const CHALLENGE_SECONDS = 300;

    public function __construct(private readonly TwoFactorService $twoFactor, private readonly RegistrationService $registration) {}

    /** Encrypted, short-lived proof that the password was right (sent back with the 6-digit code). */
    public static function challengeFor(User $user): string
    {
        return Crypt::encryptString(json_encode(['uid' => $user->id, 'exp' => now()->getTimestamp() + self::CHALLENGE_SECONDS]));
    }

    /** POST /auth/2fa/verify { challenge, code } → the session (token). */
    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate(['challenge' => ['required', 'string', 'max:2000'], 'code' => ['required', 'string', 'max:10']]);
        try {
            $c = json_decode(Crypt::decryptString($data['challenge']), true, flags: JSON_THROW_ON_ERROR);
        } catch (Throwable) {
            throw new ApiException(422, 'Sign-in expired. Enter your email and password again.', 'two_factor_expired');
        }
        if (($c['exp'] ?? 0) < now()->getTimestamp()) {
            throw new ApiException(422, 'Sign-in expired. Enter your email and password again.', 'two_factor_expired');
        }
        $user = User::query()->find($c['uid'] ?? 0);
        if (! $user || ! $this->twoFactor->enabled($user) || $user->status === 'suspended') {
            throw new ApiException(422, 'Sign-in expired. Enter your email and password again.', 'two_factor_expired');
        }

        $this->twoFactor->assertValid($user, $data['code']);
        ['token' => $token, 'user' => $user] = $this->registration->session($user->load('profile'));

        return $this->ok((new SessionResource($user, $token))->resolve($request));
    }

    /** POST /auth/2fa/setup → secret + otpauth link (shown as a QR code). Staff only. */
    public function setup(Request $request): JsonResponse
    {
        $this->staffOnly($request->user());

        return $this->ok($this->twoFactor->setup($request->user()));
    }

    /** POST /auth/2fa/confirm { code } → 2-step sign-in is on. */
    public function confirm(Request $request): JsonResponse
    {
        $this->staffOnly($request->user());
        $code = $request->validate(['code' => ['required', 'string', 'max:10']])['code'];
        $this->twoFactor->confirm($request->user(), $code);

        return $this->ok(['enabled' => true]);
    }

    /** POST /auth/2fa/disable { password, code } → off (needs both, so a stolen session can't turn it off). */
    public function disable(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate(['password' => ['required', 'string'], 'code' => ['required', 'string', 'max:10']]);
        if (! Hash::check($data['password'], $user->password)) {
            throw new ApiException(422, 'Your password is incorrect.', 'validation_failed', ['password' => ['Your password is incorrect.']]);
        }
        if ($this->twoFactor->enabled($user)) {
            $this->twoFactor->assertValid($user, $data['code']);
        }
        $this->twoFactor->disable($user);

        return $this->ok(['enabled' => false]);
    }

    private function staffOnly(User $user): void
    {
        if (! $user->isStaff()) {
            throw new ApiException(403, '2-step sign-in is for admin accounts.', 'forbidden');
        }
    }
}
