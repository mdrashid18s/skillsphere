<?php

namespace App\Services\Authentication;

use App\Models\User;
use App\Notifications\StudentMessage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Invite a friend: a student shares their code; when a friend signs up with it and verifies their
 * email, only the inviter (the code owner) gets `testing.referral_bonus_tests` extra free tests
 * (added to their free-test limit). The friend who used the code gets no bonus.
 */
class ReferralService
{
    /** The student's own code, created on first use (e.g. "AARAV7K2Q"). */
    public function codeFor(User $user): string
    {
        if ($user->referral_code) {
            return $user->referral_code;
        }
        $base = Str::upper(Str::limit(preg_replace('/[^A-Za-z]/', '', Str::ascii(strtok($user->name, ' ') ?: 'SS')) ?: 'SS', 6, ''));
        do {
            $code = $base.Str::upper(Str::random(4));
            $code = strtr($code, ['0' => 'X', 'O' => 'Q', '1' => 'Z', 'I' => 'J', 'L' => 'K']);
        } while (User::query()->where('referral_code', $code)->exists());

        $user->forceFill(['referral_code' => $code])->save();

        return $code;
    }

    /** The referrer for a code typed at sign-up (null when unknown). */
    public function referrerFor(?string $code): ?User
    {
        $code = Str::upper(trim((string) $code));

        return $code === '' ? null : User::query()->where('referral_code', $code)->where('role', User::ROLE_STUDENT)->first();
    }

    /**
     * Called once the new student's email is verified: reward the inviter, once per friend.
     * The friend is only marked as counted (referral_rewarded_at); their own free-test limit is unchanged.
     */
    public function reward(User $student): void
    {
        if (! $student->referred_by || $student->referral_rewarded_at) {
            return;
        }
        $bonus = (int) config('testing.referral_bonus_tests');

        DB::transaction(function () use ($student, $bonus) {
            $student->forceFill(['referral_rewarded_at' => now()])->save();
            $referrer = User::query()->lockForUpdate()->find($student->referred_by);
            // The inviter's reward stops after testing.referral_max_rewards friends.
            $rewarded = User::query()->where('referred_by', $student->referred_by)->whereNotNull('referral_rewarded_at')->count();
            if (! $referrer || $rewarded > (int) config('testing.referral_max_rewards')) {
                return;
            }
            $referrer->forceFill(['bonus_free_tests' => $referrer->bonus_free_tests + $bonus])->save();
            $referrer->notify(new StudentMessage(
                'info',
                'Your friend joined',
                strtok($student->name, ' ')." signed up with your code. You got {$bonus} extra free tests.",
                '/subscription',
            ));
        });
    }

    /** @return array{code: string, link: string, bonusPerFriend: int, joined: int, rewarded: int, bonusTests: int} */
    public function summary(User $user): array
    {
        $code = $this->codeFor($user);
        $friends = User::query()->where('referred_by', $user->id);

        return [
            'code' => $code,
            'link' => rtrim((string) config('app.frontend_url'), '/').'/signup?ref='.$code,
            'bonusPerFriend' => (int) config('testing.referral_bonus_tests'),
            'joined' => (clone $friends)->count(),
            'rewarded' => (clone $friends)->whereNotNull('referral_rewarded_at')->count(),
            'bonusTests' => (int) $user->bonus_free_tests,
        ];
    }
}
