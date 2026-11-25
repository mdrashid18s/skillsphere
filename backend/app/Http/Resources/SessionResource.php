<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** AuthSession (frontend/types/auth.ts): { token, user, profile } */
class SessionResource extends JsonResource
{
    public function __construct(private readonly User $user, private readonly ?string $token)
    {
        parent::__construct($user);
    }

    public function toArray(Request $request): array
    {
        $u = $this->user->loadMissing('profile');
        $p = $u->profile;

        return [
            'token' => $this->token ?? '',
            'user' => [
                'id' => (string) $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'mobile' => $u->mobile,
                'role' => $u->role,
                'emailVerifiedAt' => $u->email_verified_at?->toIso8601String(),
                'twoFactorEnabled' => $u->two_factor_confirmed_at !== null && $u->two_factor_secret !== null,
                'createdAt' => $u->created_at->toIso8601String(),
            ],
            'profile' => [
                'userId' => (string) $u->id,
                'avatarUrl' => $p?->avatar_url,
                'currentClass' => $p?->current_class,
                'board' => $p?->board,
                'targetExam' => $p?->target_exam,
                'city' => $p?->city,
                'dateOfBirth' => $p?->date_of_birth?->toDateString(),
                'notifyResults' => $p?->notify_results ?? true,
                'notifyWeekly' => $p?->notify_weekly ?? false,
                'testsCompleted' => $u->results()->count(),
            ],
        ];
    }
}
