<?php

namespace App\Services\Scoring;

use App\Models\TestResult;
use App\Models\User;
use App\Support\LocalTime;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * Practice streak rules (shown to students on the Streak page):
 *
 *  1. Every completed test keeps the streak alive for the next 30 hours.
 *  2. Sunday is a rest day: hours that fall on a Sunday (local time) are not counted,
 *     so a Saturday-evening test still lasts into Monday.
 *  3. If 30 counted hours pass without a completed test, the streak ends.
 *  4. The streak value is the number of different days with a completed test in the
 *     current unbroken run (several tests on one day count as one day).
 *  5. All tests count, whatever the course; days and Sundays follow the local timezone (India).
 */
final class StreakService
{
    public const WINDOW_HOURS = 30;

    private const WINDOW_SECONDS = self::WINDOW_HOURS * 3600;

    /** @return array{days: int, isActive: bool, longestDays: int, lastTestAt: ?string, expiresAt: ?string, secondsLeft: int, startedAt: ?string, restDayToday: bool, windowHours: int, testDaysThisRun: list<string>} */
    public function forUser(User $user): array
    {
        $times = TestResult::query()
            ->where('user_id', $user->id)
            ->orderBy('created_at')
            ->pluck('created_at')
            ->all();

        return self::summarize($times, CarbonImmutable::now());
    }

    /**
     * @param  iterable<CarbonInterface|string>  $times  completion times of tests (any order)
     * @return array{days: int, isActive: bool, longestDays: int, lastTestAt: ?string, expiresAt: ?string, secondsLeft: int, startedAt: ?string, restDayToday: bool, windowHours: int, testDaysThisRun: list<string>}
     */
    public static function summarize(iterable $times, CarbonInterface $now): array
    {
        $zone = LocalTime::zone();
        $now = CarbonImmutable::instance($now)->setTimezone($zone);

        $sorted = [];
        foreach ($times as $t) {
            $sorted[] = CarbonImmutable::parse($t)->setTimezone($zone);
        }
        usort($sorted, fn (CarbonImmutable $a, CarbonImmutable $b) => $a <=> $b);

        // Split the history into unbroken runs.
        $runs = [];
        $current = [];
        foreach ($sorted as $t) {
            if ($current !== [] && self::countedSeconds(end($current), $t) > self::WINDOW_SECONDS) {
                $runs[] = $current;
                $current = [];
            }
            $current[] = $t;
        }
        if ($current !== []) {
            $runs[] = $current;
        }

        $dayCount = fn (array $run): int => count(array_unique(array_map(fn (CarbonImmutable $t) => $t->toDateString(), $run)));
        $longest = 0;
        foreach ($runs as $run) {
            $longest = max($longest, $dayCount($run));
        }

        $last = $sorted === [] ? null : end($sorted);
        $lastRun = $runs === [] ? [] : end($runs);
        $isActive = $last !== null && self::countedSeconds($last, $now) <= self::WINDOW_SECONDS;
        $deadline = $last ? self::deadline($last) : null;

        return [
            'days' => $isActive ? $dayCount($lastRun) : 0,
            'isActive' => $isActive,
            'longestDays' => $longest,
            'lastTestAt' => $last?->utc()->toIso8601String(),
            'expiresAt' => $isActive ? $deadline->utc()->toIso8601String() : null,
            'secondsLeft' => $isActive ? max(0, (int) $now->diffInSeconds($deadline, false)) : 0,
            'startedAt' => $isActive ? $lastRun[0]->utc()->toIso8601String() : null,
            'restDayToday' => $now->isSunday(),
            'windowHours' => self::WINDOW_HOURS,
            'testDaysThisRun' => $isActive ? array_values(array_unique(array_map(fn (CarbonImmutable $t) => $t->toDateString(), $lastRun))) : [],
        ];
    }

    /** Seconds between two times, not counting time that falls on a Sunday (local time). */
    public static function countedSeconds(CarbonInterface $from, CarbonInterface $to): int
    {
        $zone = LocalTime::zone();
        $from = CarbonImmutable::instance($from)->setTimezone($zone);
        $to = CarbonImmutable::instance($to)->setTimezone($zone);
        if ($to <= $from) {
            return 0;
        }

        $total = $to->getTimestamp() - $from->getTimestamp();
        // Counted time ≤ 30 h can span at most one Sunday, so longer gaps break the streak anyway.
        if ($total > self::WINDOW_SECONDS + 2 * 86400) {
            return $total;
        }

        $sundays = 0;
        for ($day = $from->startOfDay(); $day < $to; $day = $day->addDay()) {
            if ($day->isSunday()) {
                $start = max($from->getTimestamp(), $day->getTimestamp());
                $end = min($to->getTimestamp(), $day->addDay()->getTimestamp());
                $sundays += max(0, $end - $start);
            }
        }

        return $total - $sundays;
    }

    /** When the streak ends if no further test is completed: 30 counted (non-Sunday) hours after $last. */
    public static function deadline(CarbonInterface $last): CarbonImmutable
    {
        $t = CarbonImmutable::instance($last)->setTimezone(LocalTime::zone());
        $remaining = self::WINDOW_SECONDS;

        while ($remaining > 0) {
            if ($t->isSunday()) {
                $t = $t->addDay()->startOfDay(); // skip the rest of Sunday

                continue;
            }
            $nextSunday = $t->addDay()->startOfDay();
            while (! $nextSunday->isSunday()) {
                $nextSunday = $nextSunday->addDay();
            }
            $step = min($remaining, $nextSunday->getTimestamp() - $t->getTimestamp());
            $t = $t->addSeconds($step);
            $remaining -= $step;
        }

        return $t;
    }
}
