<?php

namespace App\Services\AdaptiveEngine;

final class Recommendation
{
    public const INCREASE = 'increase';

    public const HOLD = 'hold';

    public const DECREASE = 'decrease';

    public const INSUFFICIENT = 'insufficient_data';

    /** @param array{easy: float, medium: float, hard: float} $mix */
    public function __construct(public readonly string $decision, public readonly array $mix) {}
}
