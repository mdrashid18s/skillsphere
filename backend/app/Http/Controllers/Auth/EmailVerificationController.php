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
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class EmailVerificationController extends Controller
{
    public function __construct(private readonly RegistrationService $registration, private readonly OtpService $otp) {}

    /** POST /auth/email/send-otp → issues OTP before full signup */
    public function sendOtp(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email:rfc', 'max:160'],
        ]);
        $email = strtolower(trim($data['email']));

        $existing = User::query()->where('email', $email)->whereNotNull('email_verified_at')->first();
        if ($existing) {
            throw new ApiException(422, 'An account with this email already exists.', 'already_registered');
        }

        $user = User::query()->where('email', $email)->whereNull('email_verified_at')->first();
        if (! $user) {
            $user = User::query()->create([
                'name' => 'Student',
                'email' => $email,
                'mobile' => '',
                'password' => Hash::make(Str::random(16)),
                'role' => User::ROLE_STUDENT,
            ]);
        }

        $wait = $this->otp->issue($user);

        return $this->ok(array_filter([
            'email' => $user->email,
            'resendAvailableIn' => $wait,
            'demoOtp' => $this->otp->codeForScreen(),
        ], fn ($v) => $v !== null));
    }

    /** POST /auth/email/verify-code → verifies the OTP without creating a full session yet */
    public function verifyCode(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email:rfc'],
            'code' => ['required', 'string', 'size:6'],
        ]);
        $email = strtolower(trim($data['email']));

        $user = User::query()->where('email', $email)->whereNull('email_verified_at')->first();
        if (! $user) {
            throw new ApiException(410, 'No pending code found for this email. Please request a new one.', 'otp_missing');
        }

        $this->otp->verify($user, $data['code']);

        return $this->ok(['verified' => true, 'email' => $email]);
    }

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
