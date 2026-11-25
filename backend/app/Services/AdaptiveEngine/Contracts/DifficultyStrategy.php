<?php

namespace App\Services\AdaptiveEngine\Contracts;

use App\Services\AdaptiveEngine\Recommendation;
use App\Services\AdaptiveEngine\ScopeStatistics;

/**
 * A strategy turns scope statistics into the next difficulty mix.
 * Implementations: ThresholdStrategy (today). IRT strategies can implement the same
 * contract and additionally use per-question calibration (questions.irt_*).
 */
interface DifficultyStrategy
{
    public function name(): string;

    /**
     * @param  array{easy: float, medium: float, hard: float}  $currentMix
     * @param  array<string, mixed>  $config  merged AdaptiveConfig
     */
    public function recommend(ScopeStatistics $stats, array $currentMix, array $config): Recommendation;
}
