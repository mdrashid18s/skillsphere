<?php

namespace App\Http\Controllers\Auth;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SessionResource;
use App\Models\User;
use App\Services\Authentication\OtpService;
use App\Services\Authentication\RegistrationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Laravel\Sanctum\PersonalAccessToken;

/** Forgot password (emailed 6-digit code) and change password from the profile. */
class PasswordController extends Controller
{
    public function __construct(private readonly OtpService $otp, private readonly RegistrationService $registration) {}

    /**
     * POST /auth/password/forgot { email }
     * Tells the student if the email has no account or is not verified (rate limited: 3 a minute).
     */
    public function forgot(Request $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->validate(['email' => ['required', 'email', 'max:120']])['email']));
        $user = User::query()->where('email', $email)->first();

        // Say plainly what is wrong, so a student never waits for a code that will not come.
        if (! $user) {
            throw new ApiException(404, 'No account with this email. Check the spelling or sign up.', 'account_not_found', ['email' => ['No account with this email. Check the spelling or sign up.']]);
        }
        if (! $user->isVerified()) {
            throw new ApiException(403, "This email isn't verified yet. Verify it first, then you can sign in.", 'email_unverified', ['email' => ["This email isn't verified yet."]]);
        }
        if ($user->status === 'suspended') {
            throw new ApiException(403, 'This account is suspended. Contact support.', 'account_suspended');
        }

        $wait = $request->boolean('resend') ? $this->otp->resend($user, OtpService::RESET) : $this->otp->issue($user, OtpService::RESET);

        return $this->ok(['email' => $email, 'resendAvailableIn' => $wait]);
    }

    /** POST /auth/password/reset { email, code, password } → sets the new password, signs out everywhere, returns a fresh session. */
    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:120'],
            'code' => ['required', 'digits:6'],
            'password' => ['required', 'string', 'max:72', Password::min(8)->letters()->numbers()],
        ]);
        $user = User::query()->where('email', strtolower(trim($data['email'])))->whereNotNull('email_verified_at')->first();
        if (! $user) {
            throw new ApiException(404, 'No account with this email. Go back and check the email.', 'account_not_found');
        }

        $this->otp->verify($user, $data['code'], OtpService::RESET);
        $user->forceFill(['password' => $data['password'], 'password_auto_generated' => false])->save();
        $user->tokens()->delete();

        ['token' => $token, 'user' => $user] = $this->registration->signin($user->email, $data['password']);

        return $this->ok((new SessionResource($user, $token))->resolve($request));
    }

    /** PUT /auth/password { currentPassword?, password } → other devices are signed out, this one stays signed in. */
    public function change(Request $request): JsonResponse
    {
        $user = $request->user();
        $needsCurrent = ! $user->password_auto_generated;

        $rules = [
            'password' => ['required', 'string', 'max:72', Password::min(8)->letters()->numbers()],
        ];
        if ($needsCurrent) {
            $rules['currentPassword'] = ['required', 'string'];
            $rules['password'][] = 'different:currentPassword';
        } else {
            $rules['currentPassword'] = ['nullable', 'string'];
        }

        $data = $request->validate($rules, ['password.different' => 'The new password must be different from the current one.']);

        if ($needsCurrent && ! Hash::check($data['currentPassword'], $user->password)) {
            throw new ApiException(422, 'Your current password is incorrect.', 'validation_failed', ['currentPassword' => ['Your current password is incorrect.']]);
        }

        $user->forceFill(['password' => $data['password'], 'password_auto_generated' => false])->save();
        $current = $user->currentAccessToken();
        $user->tokens()->when($current instanceof PersonalAccessToken, fn ($q) => $q->whereKeyNot($current->getKey()))->delete();

        return response()->json(null, 204);
    }
}
