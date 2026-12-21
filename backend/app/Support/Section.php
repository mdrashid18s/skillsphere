<?php

namespace App\Support;

use App\Exceptions\ApiException;
use App\Models\User;

/**
 * Which site a request comes from: the Classes site (class.skillsphere.…) or the Entrance site
 * (entrance.skillsphere.…), told by the browser's Origin header (config/sections.php). Page scripts
 * cannot change that header. The main site (localhost, the bare domain) is neither and shows both, as before.
 *
 * On a section site a student's own pages show only that kind of course (ProgressService::courseFor,
 * the course switch) and only tests of that kind can be started there (ensureAllows).
 */
class Section
{
    public const CLASSES = 'class';

    public const ENTRANCE = 'entrance';

    /** The site of the current request: "class", "entrance", or null (the main site, a job, the console). */
    public static function current(): ?string
    {
        if (! app()->bound('request')) {
            return null;
        }

        return self::forOrigin(request()->headers->get('Origin'));
    }

    /** The site an origin ("http://class.skillsphere.test:3000") belongs to, or null. */
    public static function forOrigin(?string $origin): ?string
    {
        $host = strtolower((string) parse_url((string) $origin, PHP_URL_HOST));
        if ($host === '') {
            return null;
        }
        if (in_array($host, array_map('strtolower', config('sections.class_hosts', [])), true)) {
            return self::CLASSES;
        }
        if (in_array($host, array_map('strtolower', config('sections.entrance_hosts', [])), true)) {
            return self::ENTRANCE;
        }

        return null;
    }

    /**
     * The site that applies to this student's data: the request's site when the student is the one
     * signed in (their own pages). Staff looking at a student, jobs and the main site get null.
     */
    public static function for(User $user): ?string
    {
        $section = self::current();

        return $section !== null && $user->is(request()->user()) ? $section : null;
    }

    /** The profile's active_track for a site ("class" or "exam"). */
    public static function track(string $section): string
    {
        return $section === self::CLASSES ? 'class' : 'exam';
    }

    /** A test of a class ($isClass) or of an exam can't be started on the other kind's site. */
    public static function ensureAllows(User $user, bool $isClass): void
    {
        $section = self::for($user);
        if ($section !== null && ($section === self::CLASSES) !== $isClass) {
            throw new ApiException(403, $isClass
                ? 'Class tests are on the Classes site. Open it from the home page.'
                : 'Entrance exam tests are on the Entrance site. Open it from the home page.', 'other_section');
        }
    }
}
