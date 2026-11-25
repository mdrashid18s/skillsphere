<?php

namespace App\Services\AdaptiveEngine;

/** Moves probability mass between the easy and hard buckets in capped steps. */
final class MixShifter
{
    /**
     * @param  array{easy: float, medium: float, hard: float}  $mix
     * @param  int  $direction  +1 harder, −1 easier
     * @return array{easy: float, medium: float, hard: float}
     */
    public static function shift(array $mix, int $direction, float $step, float $minBucket = 0.10): array
    {
        $from = $direction > 0 ? 'easy' : 'hard';
        $to = $direction > 0 ? 'hard' : 'easy';
        $move = max(0.0, min($step, $mix[$from] - $minBucket));
        $mix[$from] -= $move;
        $mix[$to] += $move / 2;
        $mix['medium'] += $move / 2;

        return self::normalise($mix);
    }

    /** @return array{easy: float, medium: float, hard: float} */
    public static function normalise(array $mix): array
    {
        $sum = array_sum($mix) ?: 1;

        return [
            'easy' => round($mix['easy'] / $sum, 3),
            'medium' => round($mix['medium'] / $sum, 3),
            'hard' => round($mix['hard'] / $sum, 3),
        ];
    }
}
