<?php

use App\Models\ActivityLog;
use App\Models\TestAttempt;
use App\Services\Testing\AttemptService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

/*
| Safety net for timer enforcement: if a delayed AutoSubmitExpiredAttempt job was lost,
| this sweep submits any attempt whose server deadline has passed.
*/
Artisan::command('attempts:sweep-expired', function (AttemptService $attempts) {
    $n = 0;
    TestAttempt::query()
        ->where('status', TestAttempt::IN_PROGRESS)
        ->where('expires_at', '<', now()->subSeconds((int) config('testing.grace_seconds')))
        ->chunkById(100, function ($chunk) use ($attempts, &$n) {
            foreach ($chunk as $attempt) {
                $n += $attempts->enforceExpiry($attempt) ? 1 : 0;
            }
        });
    $this->info("Auto-submitted {$n} expired attempts.");
})->purpose('Auto-submit test attempts whose time limit has passed');

Schedule::command('attempts:sweep-expired')->everyMinute()->withoutOverlapping();

// Remove sign-in tokens that expired more than a day ago.
Schedule::command('sanctum:prune-expired --hours=24')->daily();

// Journey logs are kept for 180 days.
Schedule::call(fn () => ActivityLog::query()->where('created_at', '<', now()->subDays(180))->delete())->daily()->name('prune-activity-logs');
