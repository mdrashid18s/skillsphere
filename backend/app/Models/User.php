<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_STUDENT = 'student';

    /** Content team: catalog and question bank only. */
    public const ROLE_CONTENT_MANAGER = 'content_manager';

    /** Reads the questions waiting for review and publishes them (or sends them back with a reason). */
    public const ROLE_REVIEWER = 'reviewer';

    /** Platform owner: manages students, tests, results, subscriptions and content. */
    public const ROLE_SUPER_ADMIN = 'super_admin';

    /** The built-in team roles; the super admin can add more (App\Models\StaffRole — users.role holds its key). */
    public const TEAM_ROLES = [self::ROLE_REVIEWER, self::ROLE_CONTENT_MANAGER];

    protected $fillable = ['name', 'email', 'mobile', 'password', 'role', 'status', 'referral_code', 'referred_by', 'referral_rewarded_at', 'bonus_free_tests'];

    protected $hidden = ['password', 'remember_token', 'two_factor_secret'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
            'referral_rewarded_at' => 'datetime',
            'password' => 'hashed',
            'permissions' => 'array',
        ];
    }

    /**
     * A person's name as shown anywhere: extra spaces removed and each word starting with a capital
     * ("md  rashid" → "Md Rashid"), whatever case it was typed or stored in.
     */
    public static function displayName(string $name): string
    {
        $clean = trim((string) preg_replace('/\s+/u', ' ', $name));

        return mb_convert_case($clean, MB_CASE_TITLE, 'UTF-8');
    }

    /** Every read of the name (pages, lists, emails, API) is the display form; the stored value is unchanged. */
    protected function name(): Attribute
    {
        return Attribute::make(get: fn (?string $value) => $value === null ? null : self::displayName($value));
    }

    /** The super admin and every team member (any role other than student, including roles the super admin added). */
    public function isStaff(): bool
    {
        return is_string($this->role) && $this->role !== '' && $this->role !== self::ROLE_STUDENT;
    }

    /** The role as people read it: "Super admin", "Reviewer", or the name the super admin gave a role. */
    public function roleName(): string
    {
        return match ($this->role) {
            self::ROLE_SUPER_ADMIN => 'Super admin',
            self::ROLE_STUDENT => 'Student',
            default => StaffRole::findByKey((string) $this->role)?->name ?? Str::headline((string) $this->role),
        };
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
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

    /**
     * What this user may do in the admin panel, as { section: [actions] } (see config/permissions.php).
     * Super admin: every section and action, plus "team". A member: the access saved by the super admin,
     * or their role's defaults when none is saved. Students: nothing.
     *
     * @return array<string, list<string>>
     */
    public function accessMap(): array
    {
        if ($this->role === self::ROLE_SUPER_ADMIN) {
            return array_map(fn (array $s) => $s['actions'], config('permissions.sections', [])) + ['team' => config('permissions.actions')];
        }
        if (! $this->isStaff()) {
            return [];
        }

        return self::cleanAccess($this->permissions ?? StaffRole::findByKey((string) $this->role)?->access ?? []);
    }

    /** May this user do $action ("view", "add", "update", "delete") in $section? Any action includes view. */
    public function hasAccess(string $section, string $action = 'view'): bool
    {
        $actions = $this->accessMap()[$section] ?? [];

        return in_array($action, $actions, true) || ($action === 'view' && $actions !== []);
    }

    /**
     * Keeps only real sections and the actions each allows, adds "view" wherever another action is
     * given, and drops sections left empty. "team" is never given to a member.
     *
     * @param  array<mixed>  $access
     * @return array<string, list<string>>
     */
    public static function cleanAccess(array $access): array
    {
        $clean = [];
        foreach (config('permissions.sections', []) as $key => $section) {
            $given = array_intersect($section['actions'], (array) ($access[$key] ?? []));
            if ($given === []) {
                continue;
            }
            $clean[$key] = array_values(array_filter($section['actions'], fn (string $a) => $a === 'view' || in_array($a, $given, true)));
        }

        return $clean;
    }

    public function isVerified(): bool
    {
        return $this->email_verified_at !== null;
    }
}
