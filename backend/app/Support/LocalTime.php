<?php

namespace App\Support;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * Times are stored in UTC (config app.timezone). Day / week / month boundaries that people see
 * (today, streaks, "this month" revenue, daily charts) follow the platform's local timezone, India by default.
 */
final class LocalTime
{
    public static function zone(): string
    {
        return (string) config('app.local_timezone', 'Asia/Kolkata');
    }

    /** Current time in the local timezone. */
    public static function now(): Carbon
    {
        return now()->setTimezone(self::zone());
    }

    /** A stored (UTC) time converted to local time. */
    public static function of(?CarbonInterface $time): ?Carbon
    {
        return $time ? Carbon::instance($time)->setTimezone(self::zone()) : null;
    }

    /** Local calendar date (Y-m-d) of a stored time. */
    public static function date(?CarbonInterface $time): ?string
    {
        return self::of($time)?->toDateString();
    }

    /** Start of a local day ("2026-11-25" or now) as a UTC time, for querying stored timestamps. */
    public static function startOfDayUtc(?string $date = null): Carbon
    {
        return ($date ? Carbon::parse($date, self::zone()) : self::now())->startOfDay()->utc();
    }

    public static function endOfDayUtc(string $date): Carbon
    {
        return Carbon::parse($date, self::zone())->endOfDay()->utc();
    }
}
