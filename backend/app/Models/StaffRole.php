<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * A team role: built in (reviewer, content manager) or added by the super admin. users.role holds
 * its key. "access" ({ section: [actions] }) is what a new member of the role starts with.
 *
 * @property string $key
 * @property string $name
 * @property ?string $description
 * @property array<string, list<string>> $access
 * @property bool $is_system
 */
class StaffRole extends Model
{
    /** Keys a team role can never take. */
    public const RESERVED_KEYS = [User::ROLE_STUDENT, User::ROLE_SUPER_ADMIN];

    protected $fillable = ['key', 'name', 'description', 'access', 'is_system'];

    /** @var array<string, ?StaffRole> Looked up once per request. */
    private static array $byKey = [];

    protected static function booted(): void
    {
        static::saved(fn () => self::forgetCache());
        static::deleted(fn () => self::forgetCache());
    }

    protected function casts(): array
    {
        return [
            'access' => 'array',
            'is_system' => 'boolean',
        ];
    }

    public function members(): HasMany
    {
        return $this->hasMany(User::class, 'role', 'key');
    }

    public static function findByKey(string $key): ?self
    {
        if (! array_key_exists($key, self::$byKey)) {
            self::$byKey[$key] = self::query()->where('key', $key)->first();
        }

        return self::$byKey[$key];
    }

    /** Forget the per-request lookups (after a role is added, changed or deleted). */
    public static function forgetCache(): void
    {
        self::$byKey = [];
    }

    /** A unique key from the name: "Accounts Manager" → "accounts_manager" (role_N when the name has no Latin letters). */
    public static function keyFor(string $name): string
    {
        $base = Str::limit(Str::slug($name, '_'), 26, '') ?: 'role';
        $key = $base;
        for ($n = 2; in_array($key, self::RESERVED_KEYS, true) || self::query()->where('key', $key)->exists(); $n++) {
            $key = "{$base}_{$n}";
        }

        return $key;
    }
}
