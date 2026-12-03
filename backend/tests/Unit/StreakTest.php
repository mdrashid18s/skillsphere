<?php

namespace Tests\Unit;

use App\Services\Scoring\InsightsService;
use App\Services\Scoring\StreakService;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Streak rules: each test keeps the streak alive for 30 hours; Sunday hours are not counted
 * (rest day); the value is the number of different test days in the unbroken run.
 * Times below are India time. 2026-12-05 = Saturday, 2026-12-06 = Sunday, 2026-12-07 = Monday.
 */
class StreakTest extends TestCase
{
    private static function ist(string $t): CarbonImmutable
    {
        return CarbonImmutable::parse($t, 'Asia/Kolkata');
    }

    /** @param list<string> $tests */
    private function summary(array $tests, string $now): array
    {
        config(['app.local_timezone' => 'Asia/Kolkata']);

        return StreakService::summarize(array_map(fn ($t) => self::ist($t), $tests), self::ist($now));
    }

    public static function cases(): array
    {
        return [
            'within 30 hours continues' => [['2026-12-01 09:00', '2026-12-02 14:00'], '2026-12-02 15:00', 2, true],
            'exactly 30 hours later still alive' => [['2026-12-01 09:00'], '2026-12-02 15:00', 1, true],
            'just over 30 hours breaks it' => [['2026-12-01 09:00'], '2026-12-02 15:01', 0, false],
            'gap over 30h between tests restarts the count' => [['2026-12-01 08:00', '2026-12-02 16:00'], '2026-12-02 17:00', 1, true],
            'several tests on one day count once' => [['2026-12-01 09:00', '2026-12-01 18:00', '2026-12-02 10:00'], '2026-12-02 11:00', 2, true],
            'Sat evening to Mon morning (Sunday not counted)' => [['2026-12-05 18:00', '2026-12-07 10:00'], '2026-12-07 11:00', 2, true],
            'Sat evening, checked late Monday (30h of Sat+Mon)' => [['2026-12-05 18:00'], '2026-12-07 23:59', 1, true],
            'Sat morning, Monday too late' => [['2026-12-05 08:00'], '2026-12-07 23:00', 0, false],
            'Sunday test counts as a day' => [['2026-12-05 18:00', '2026-12-06 11:00', '2026-12-07 09:00'], '2026-12-07 10:00', 3, true],
            'no tests' => [[], '2026-12-07 10:00', 0, false],
        ];
    }

    #[DataProvider('cases')]
    public function test_streak_rules(array $tests, string $now, int $days, bool $active): void
    {
        $s = $this->summary($tests, $now);

        $this->assertSame($days, $s['days']);
        $this->assertSame($active, $s['isActive']);
    }

    public function test_deadline_skips_sunday(): void
    {
        config(['app.local_timezone' => 'Asia/Kolkata']);

        // Tuesday 09:00 + 30h = Wednesday 15:00.
        $this->assertSame('2026-12-02 15:00', StreakService::deadline(self::ist('2026-12-01 09:00'))->format('Y-m-d H:i'));
        // Saturday 18:00: 6h left on Saturday, Sunday skipped, 24h on Monday → Tuesday 00:00.
        $this->assertSame('2026-12-08 00:00', StreakService::deadline(self::ist('2026-12-05 18:00'))->format('Y-m-d H:i'));
        // A Sunday test: the clock starts on Monday 00:00 → Tuesday 06:00.
        $this->assertSame('2026-12-08 06:00', StreakService::deadline(self::ist('2026-12-06 11:00'))->format('Y-m-d H:i'));
    }

    public function test_seconds_left_and_longest(): void
    {
        $s = $this->summary(['2026-11-20 09:00', '2026-11-21 09:00', '2026-11-23 09:00', '2026-12-01 09:00'], '2026-12-02 09:00');

        $this->assertSame(1, $s['days']);
        $this->assertSame(6 * 3600, $s['secondsLeft']);
        // 20 Nov (Fri) → 21 Nov (Sat) → 23 Nov (Mon, Sunday skipped) = 3 days.
        $this->assertSame(3, $s['longestDays']);
    }

    public function test_weekly_goal_is_six(): void
    {
        $this->assertSame(6, InsightsService::WEEKLY_GOAL);
    }
}
