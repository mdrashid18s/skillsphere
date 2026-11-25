<?php

namespace App\Http\Controllers\Auth;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\VerifyEmailRequest;
use App\Http\Resources\SessionResource;
use App\Models\User;
use App\Services\Authentication\OtpService;
use App\Services\Authentication\RegistrationService;
use Illuminate\Http\JsonResponse;

class EmailVerificationController extends Controller
{
    public function __construct(private readonly RegistrationService $registration, private readonly OtpService $otp) {}

    /** POST /auth/email/verify → verifies, creates profile, returns a session. */
    public function verify(VerifyEmailRequest $request): JsonResponse
    {
        ['token' => $token, 'user' => $user] = $this->registration->verify($request->input('email'), $request->input('code'));

        return $this->ok((new SessionResource($user, $token))->resolve($request));
    }

    /** POST /auth/email/resend */
    public function resend(VerifyEmailRequest $request): JsonResponse
    {
        $user = User::query()->where('email', strtolower(trim($request->input('email'))))->whereNull('email_verified_at')->first();
        if (! $user) {
            throw new ApiException(410, 'No pending verification for this email.', 'otp_missing');
        }

        $wait = $this->otp->resend($user);

        return $this->ok(array_filter(['email' => $user->email, 'resendAvailableIn' => $wait, 'demoOtp' => $this->otp->codeForScreen()], fn ($v) => $v !== null));
    }
}
