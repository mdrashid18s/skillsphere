<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_STUDENT = 'student';

    /** Content team: catalog and question bank only. */
    public const ROLE_CONTENT_MANAGER = 'content_manager';

    /** Platform owner: manages students, tests, results, subscriptions and content. */
    public const ROLE_SUPER_ADMIN = 'super_admin';

    protected $fillable = ['name', 'email', 'mobile', 'password', 'role', 'status', 'referral_code', 'referred_by', 'referral_rewarded_at', 'bonus_free_tests'];

    protected $hidden = ['password', 'remember_token', 'two_factor_secret'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
            'referral_rewarded_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function isStaff(): bool
    {
        return in_array($this->role, [self::ROLE_SUPER_ADMIN, self::ROLE_CONTENT_MANAGER], true);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function profile(): HasOne
    {
        return $this->hasOne(Profile::class);
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(TestAttempt::class);
    }

    public function results(): HasMany
    {
        return $this->hasMany(TestResult::class);
    }

    public function skillScores(): HasMany
    {
        return $this->hasMany(SkillScore::class);
    }

    public function hasPermission(string $permission): bool
    {
        return in_array($permission, config("permissions.roles.{$this->role}", []), true);
    }

    public function isVerified(): bool
    {
        return $this->email_verified_at !== null;
    }
}
