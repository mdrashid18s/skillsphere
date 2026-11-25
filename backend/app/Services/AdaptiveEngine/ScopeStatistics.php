<?php

namespace App\Services\AdaptiveEngine;

/** Aggregated answers for one scope within the rolling window. */
final class ScopeStatistics
{
    /** @param array<string, array{answered: int, correct: int}> $byDifficulty */
    public function __construct(
        public readonly int $answered,
        public readonly int $correct,
        public readonly int $uniqueStudents,
        public readonly array $byDifficulty = [],
    ) {}

    public function correctRate(): ?float
    {
        return $this->answered > 0 ? $this->correct / $this->answered : null;
    }
}
