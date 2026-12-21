<?php

namespace App\Services\Authentication;

use App\Exceptions\ApiException;
use App\Http\Resources\SessionResource;
use App\Models\EmailVerification;
use App\Models\Profile;
use App\Models\User;
use App\Support\Section;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class RegistrationService
{
    public function __construct(private readonly OtpService $otp, private readonly ReferralService $referrals) {}

    /**
     * Students sign up directly on the platform.
     *
     * @return array{email: string, resendAvailableIn: int}
     */
    public function register(array $data): array
    {
        $email = strtolower(trim($data['email']));

        $pendingVerification = EmailVerification::query()
            ->where('email', $email)
            ->where('purpose', OtpService::VERIFY)
            ->whereNotNull('verified_at')
            ->where('verified_at', '>=', now()->subMinutes(30))
            ->latest('id')
            ->first();

        $isPreVerified = (bool) $pendingVerification;

        $user = DB::transaction(function () use ($data, $email, $isPreVerified) {
            // The unverified sign-up from a wrong email the student just corrected is removed.
            $previousEmail = strtolower(trim((string) ($data['previous_email'] ?? '')));
            if ($previousEmail !== '' && $previousEmail !== $email) {
                User::query()->where('email', $previousEmail)->whereNull('email_verified_at')->where('role', User::ROLE_STUDENT)->delete();
            }

            $existing = User::query()->where('email', $email)->whereNull('email_verified_at')->where('role', User::ROLE_STUDENT)->first();

            if ($existing) {
                $existing->update([
                    'name' => trim($data['name']),
                    'mobile' => preg_replace('/\s+/', '', $data['mobile']),
                    'password' => $data['password'],
                    'referred_by' => $this->referrals->referrerFor($data['referral_code'] ?? null)?->id,
                ]);
                $user = $existing;
            } else {
                $user = User::query()->create([
                    'name' => trim($data['name']),
                    'email' => $email,
                    'mobile' => preg_replace('/\s+/', '', $data['mobile']),
                    'password' => $data['password'],
                    'role' => User::ROLE_STUDENT,
                    'referred_by' => $this->referrals->referrerFor($data['referral_code'] ?? null)?->id,
                ]);
            }

            // email_verified_at & password_auto_generated are not mass-assignable, so set explicitly.
            $user->forceFill(array_filter([
                'email_verified_at' => $isPreVerified ? now() : null,
                'password_auto_generated' => $isPreVerified && ! empty($data['auto_password']),
            ], fn ($v) => $v !== null))->save();

            return $user;
        });

        if ($isPreVerified) {
            if (! Profile::query()->where('user_id', $user->id)->exists()) {
                Profile::query()->create(['user_id' => $user->id] + $this->signupSection());
            }
            $this->referrals->reward($user->fresh());
            ['token' => $token, 'user' => $freshUser] = $this->session($user->fresh('profile'));

            return [
                'email' => $email,
                'verified' => true,
                'session' => (new SessionResource($freshUser, $token))->resolve(request()),
            ];
        }

        $wait = $this->otp->issue($user);

        return ['email' => $email, 'resendAvailableIn' => $wait];
    }

    /** Verify OTP, mark email verified, create the profile and issue a Sanctum token. */
    public function verify(string $email, string $code): array
    {
        $user = User::query()->where('email', strtolower(trim($email)))->first();
        if (! $user) {
            throw new ApiException(404, 'Account not found.', 'not_found');
        }
        if ($user->isVerified()) {
            throw new ApiException(409, 'This email is already verified. Please sign in.', 'already_verified');
        }

        $this->otp->verify($user, $code);

        DB::transaction(function () use ($user) {
            $user->forceFill(['email_verified_at' => now()])->save();
            Profile::query()->firstOrCreate(['user_id' => $user->id], $this->signupSection());
        });
        $this->referrals->reward($user->fresh());

        return $this->session($user->fresh('profile'));
    }

    public function signin(string $email, string $password): array
    {
        return $this->session($this->checkCredentials($email, $password)->load('profile'));
    }

    /** The user, if the email and password are right and the account may sign in; throws otherwise. */
    public function checkCredentials(string $email, string $password): User
    {
        $user = User::query()->where('email', strtolower(trim($email)))->first();
        if (! $user || ! Hash::check($password, $user->password)) {
            throw new ApiException(401, 'Incorrect email or password.', 'invalid_credentials');
        }
        if (! $user->isVerified()) {
            throw new ApiException(403, 'Please verify your email to continue.', 'email_unverified');
        }
        if ($user->status === 'suspended') {
            throw new ApiException(403, 'This account is suspended. Contact support.', 'account_suspended');
        }

        return $user;
    }

    /**
     * Signed up on the Classes or the Entrance site: the new profile starts on that kind of course
     * (active_track), so the main site later sends the student back to that site.
     *
     * @return array{active_track?: string}
     */
    private function signupSection(): array
    {
        $section = Section::current();

        return $section ? ['active_track' => Section::track($section)] : [];
    }

    /** @return array{token: string, user: User} */
    public function session(User $user): array
    {
        $token = $user->createToken('spa', [$user->role])->plainTextToken;

        return ['token' => $token, 'user' => $user];
    }
}
