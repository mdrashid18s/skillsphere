<?php

namespace App\Jobs;

use App\Models\TestAttempt;
use App\Services\Testing\AttemptService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Dispatched with a delay of (expires_at + grace) when an attempt starts. Submits the attempt
 * if the student never did — e.g. they closed the browser. Idempotent.
 */
class AutoSubmitExpiredAttempt implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public int $backoff = 10;

    public function __construct(public readonly int $attemptId) {}

    public function uniqueId(): string
    {
        return (string) $this->attemptId;
    }

    public function handle(AttemptService $attempts): void
    {
        $attempt = TestAttempt::query()->find($this->attemptId);
        if ($attempt) {
            $attempts->enforceExpiry($attempt);
        }
    }
}
