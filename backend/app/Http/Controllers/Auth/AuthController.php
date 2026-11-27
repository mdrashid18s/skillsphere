<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\SigninRequest;
use App\Http\Requests\Auth\SignupRequest;
use App\Http\Resources\SessionResource;
use App\Models\User;
use App\Services\Authentication\RegistrationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(private readonly RegistrationService $registration) {}

    /** POST /auth/signup */
    public function signup(SignupRequest $request): JsonResponse
    {
        return $this->ok($this->registration->register($request->validated()), 201);
    }

    /** POST /auth/signin */
    public function signin(SigninRequest $request): JsonResponse
    {
        // Password checked; with 2-step sign-in on, the token comes only after the authenticator code.
        $user = $this->registration->checkCredentials($request->input('email'), $request->input('password'));
        if ($user->two_factor_confirmed_at !== null && $user->two_factor_secret !== null) {
            return $this->ok(['twoFactor' => true, 'challenge' => TwoFactorController::challengeFor($user)]);
        }
        ['token' => $token, 'user' => $user] = $this->registration->session($user->load('profile'));

        return $this->ok((new SessionResource($user, $token))->resolve($request));
    }

    /** POST or GET /auth/check-email – checks if an account with this email exists */
    public function checkEmail(Request $request): JsonResponse
    {
        $email = strtolower(trim((string) ($request->input('email') ?? $request->query('email') ?? '')));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->ok(['exists' => false, 'email' => $email]);
        }
        $exists = User::where('email', $email)->whereNotNull('email_verified_at')->exists();

        return $this->ok(['exists' => $exists, 'email' => $email]);
    }

    /** GET /auth/me */
    public function me(Request $request): JsonResponse
    {
        return $this->ok((new SessionResource($request->user(), null))->resolve($request));
    }

    /** POST /auth/signout – revokes only the current token. */
    public function signout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(null, 204);
    }
}
