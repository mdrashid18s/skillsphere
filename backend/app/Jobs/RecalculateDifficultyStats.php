<?php

namespace App\Jobs;

use App\Services\AdaptiveEngine\AdaptiveEngineService;
use App\Services\AdaptiveEngine\ScopeKey;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Refreshes one scope's statistics after a submission. Unique per scope so bursts collapse into one run. */
class RecalculateDifficultyStats implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $uniqueFor = 300;

    public function __construct(public readonly ScopeKey $scope) {}

    public function uniqueId(): string
    {
        return $this->scope->toString();
    }

    public function handle(AdaptiveEngineService $engine): void
    {
        $engine->recalculate($this->scope);
    }
}
