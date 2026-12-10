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
                // How the role reads: "Super admin", "Reviewer" or a role the super admin added.
                'roleName' => $u->roleName(),
                'emailVerifiedAt' => $u->email_verified_at?->toIso8601String(),
                'hasAutoPassword' => (bool) $u->password_auto_generated,
                'twoFactorEnabled' => $u->two_factor_confirmed_at !== null && $u->two_factor_secret !== null,
                'createdAt' => $u->created_at->toIso8601String(),
                // Admin panel access { section: [view|add|update|delete] } (empty for students).
                'access' => (object) $u->accessMap(),
            ],
            'profile' => [
                'userId' => (string) $u->id,
                'avatarUrl' => $p?->avatar_url,
                'currentClass' => $p?->current_class,
                'board' => $p?->board,
                'targetExam' => $p?->target_exam,
                // The course switched to in My Profile: "class" or "exam" (null: decided automatically).
                'activeTrack' => $p?->active_track,
                'subjectLevels' => (object) ($p?->subject_levels ?? []),
                'city' => $p?->city,
                'dateOfBirth' => $p?->date_of_birth?->toDateString(),
                'notifyResults' => $p?->notify_results ?? true,
                'notifyWeekly' => $p?->notify_weekly ?? false,
                'notifyStreak' => $p?->notify_streak ?? true,
                'parentName' => $p?->parent_name,
                'parentMobile' => $p?->parent_mobile,
                'parentEmail' => $p?->parent_email,
                'testsCompleted' => $u->results()->count(),
            ],
        ];
    }
}
