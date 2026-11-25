<?php

namespace App\Services\AdaptiveEngine\Strategies;

use App\Services\AdaptiveEngine\Contracts\DifficultyStrategy;
use App\Services\AdaptiveEngine\MixShifter;
use App\Services\AdaptiveEngine\Recommendation;
use App\Services\AdaptiveEngine\ScopeStatistics;

/**
 * Rule:
 *  - fewer than min_sample_size answers or min_unique_students students → keep current mix
 *  - correct rate above increase_threshold → shift harder by max_step
 *  - correct rate below decrease_threshold → shift easier by max_step
 *  - otherwise hold
 * Steps compound across recalculations, so difficulty moves gradually.
 */
class ThresholdStrategy implements DifficultyStrategy
{
    public function name(): string
    {
        return 'threshold';
    }

    public function recommend(ScopeStatistics $stats, array $currentMix, array $config): Recommendation
    {
        if ($stats->answered < $config['min_sample_size'] || $stats->uniqueStudents < $config['min_unique_students']) {
            return new Recommendation(Recommendation::INSUFFICIENT, $currentMix);
        }

        $rate = (float) $stats->correctRate();
        if ($rate > $config['increase_threshold']) {
            return new Recommendation(Recommendation::INCREASE, MixShifter::shift($currentMix, 1, $config['max_step'], $config['min_bucket']));
        }
        if ($rate < $config['decrease_threshold']) {
            return new Recommendation(Recommendation::DECREASE, MixShifter::shift($currentMix, -1, $config['max_step'], $config['min_bucket']));
        }

        return new Recommendation(Recommendation::HOLD, $currentMix);
    }
}
