<?php

namespace Tests\Unit;

use App\Services\AdaptiveEngine\MixShifter;
use App\Services\AdaptiveEngine\Recommendation;
use App\Services\AdaptiveEngine\ScopeStatistics;
use App\Services\AdaptiveEngine\Strategies\ThresholdStrategy;
use PHPUnit\Framework\TestCase;

class ThresholdStrategyTest extends TestCase
{
    private array $cfg = ['min_sample_size' => 200, 'min_unique_students' => 20, 'increase_threshold' => 0.75, 'decrease_threshold' => 0.45, 'max_step' => 0.10, 'min_bucket' => 0.10];

    private array $mix = ['easy' => 0.3, 'medium' => 0.5, 'hard' => 0.2];

    public function test_small_samples_never_change_difficulty(): void
    {
        // Perfect score, but only one student.
        $r = (new ThresholdStrategy)->recommend(new ScopeStatistics(500, 500, 1), $this->mix, $this->cfg);
        $this->assertSame(Recommendation::INSUFFICIENT, $r->decision);
        $this->assertSame($this->mix, $r->mix);

        $r = (new ThresholdStrategy)->recommend(new ScopeStatistics(150, 150, 60), $this->mix, $this->cfg);
        $this->assertSame(Recommendation::INSUFFICIENT, $r->decision);
    }

    public function test_high_performance_shifts_harder_by_capped_step(): void
    {
        $r = (new ThresholdStrategy)->recommend(new ScopeStatistics(1000, 820, 50), $this->mix, $this->cfg);
        $this->assertSame(Recommendation::INCREASE, $r->decision);
        $this->assertEqualsWithDelta(0.2, $r->mix['easy'], 0.001);
        $this->assertEqualsWithDelta(0.25, $r->mix['hard'], 0.001);
        $this->assertEqualsWithDelta(1.0, array_sum($r->mix), 0.002);
    }

    public function test_low_performance_shifts_easier(): void
    {
        $r = (new ThresholdStrategy)->recommend(new ScopeStatistics(1000, 300, 50), $this->mix, $this->cfg);
        $this->assertSame(Recommendation::DECREASE, $r->decision);
        $this->assertGreaterThan(0.3, $r->mix['easy']);
        $this->assertLessThan(0.2, $r->mix['hard']);
    }

    public function test_buckets_never_drop_below_minimum(): void
    {
        $mix = ['easy' => 0.12, 'medium' => 0.5, 'hard' => 0.38];
        $out = MixShifter::shift($mix, 1, 0.1, 0.1);
        $this->assertGreaterThanOrEqual(0.1, $out['easy']);
    }
}
