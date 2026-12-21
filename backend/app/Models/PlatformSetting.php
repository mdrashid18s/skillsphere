<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class PlatformSetting extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['key', 'value', 'updated_by'];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    /** Container key of the per-request memo of read settings (scoped: reset for each request and queued job). */
    public const MEMO = 'platform_settings.memo';

    protected static function booted(): void
    {
        static::saved(fn (self $setting) => static::forget($setting->key));
        static::deleted(fn (self $setting) => static::forget($setting->key));
    }

    /**
     * Read from the database once per request (a test log list asks for the same rules for every row),
     * so edits still apply from the next request on; with a default.
     */
    public static function get(string $key, mixed $default = null): mixed
    {
        $memo = static::memo();
        if (! $memo->offsetExists($key)) {
            $memo[$key] = static::query()->find($key)?->value;
        }

        return $memo[$key] ?? $default;
    }

    public static function put(string $key, mixed $value, ?int $userId = null): void
    {
        static::query()->updateOrCreate(['key' => $key], ['value' => $value, 'updated_by' => $userId]);
        static::forget($key);
        Cache::forget("platform_setting:{$key}");
    }

    public static function forget(string $key): void
    {
        static::memo()->offsetUnset($key);
    }

    /** @return \ArrayObject<string, mixed> */
    private static function memo(): \ArrayObject
    {
        $app = app();
        if (! $app->bound(self::MEMO)) {
            $app->scoped(self::MEMO, fn () => new \ArrayObject);
        }

        return $app->make(self::MEMO);
    }
}
