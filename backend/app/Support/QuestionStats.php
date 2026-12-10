<?php

namespace App\Support;

use Closure;
use Illuminate\Support\Facades\Cache;

/**
 * Cache for counts over the question bank (lakhs of rows): kept until a question, the catalog or a
 * plan changes — every such change calls flush() (through PublicCatalogController::flushCache), which
 * moves to a new version so all old counts are dropped at once.
 */
class QuestionStats
{
    private const VERSION_KEY = 'question-stats:version';

    /** Longest a count is kept even without a change (safety net). */
    private const TTL_SECONDS = 1800;

    /**
     * @template T
     *
     * @param  Closure(): T  $compute
     * @return T
     */
    public static function remember(string $key, Closure $compute): mixed
    {
        $version = (int) Cache::get(self::VERSION_KEY, 1);

        return Cache::remember("question-stats:v{$version}:{$key}", self::TTL_SECONDS, $compute);
    }

    public static function flush(): void
    {
        Cache::forever(self::VERSION_KEY, (int) Cache::get(self::VERSION_KEY, 1) + 1);
    }
}
