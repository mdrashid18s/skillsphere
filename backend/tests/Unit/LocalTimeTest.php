<?php

namespace Tests\Unit;

use App\Support\LocalTime;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class LocalTimeTest extends TestCase
{
    public function test_days_follow_india_time_while_storage_stays_utc(): void
    {
        config(['app.local_timezone' => 'Asia/Kolkata']);

        // 20:00 UTC on the 24th is already 01:30 on the 25th in India.
        $this->assertSame('2026-11-25', LocalTime::date(Carbon::parse('2026-11-24 20:00:00', 'UTC')));
        $this->assertSame('2026-11-24 18:30:00', LocalTime::startOfDayUtc('2026-11-25')->format('Y-m-d H:i:s'));
        $this->assertSame('2026-11-25 18:29:59', LocalTime::endOfDayUtc('2026-11-25')->format('Y-m-d H:i:s'));
    }
}
