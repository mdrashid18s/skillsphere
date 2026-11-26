<?php

use App\Models\ActivityLog;
use App\Models\TestAttempt;
use App\Models\User;
use App\Notifications\ParentReportNotification;
use App\Notifications\WeeklyDigestNotification;
use App\Services\Scoring\ParentReportService;
use App\Services\Testing\AttemptService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Notification;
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

// Scheduled work runs inside the scheduler process (Artisan::call), not as a separate php.exe:
// a child process would start without the -d opcache.enable_cli=0 flag this machine needs.
Schedule::call(fn () => Artisan::call('attempts:sweep-expired'))->everyMinute()->name('attempts-sweep-expired')->withoutOverlapping();

// Remove sign-in tokens that expired more than a day ago.
Schedule::call(fn () => Artisan::call('sanctum:prune-expired', ['--hours' => 24]))->daily()->name('sanctum-prune-expired');

// Journey logs are kept for 180 days.
Schedule::call(fn () => ActivityLog::query()->where('created_at', '<', now()->subDays(180))->delete())->daily()->name('prune-activity-logs');

/*
| Weekly progress email for students who turned it on in Settings (Monday 9:00 India time).
| Each student gets at most one digest in 6 days, so a re-run never sends twice.
*/
Artisan::command('digest:weekly', function () {
    $sent = 0;
    User::query()->where('role', User::ROLE_STUDENT)->where('status', '!=', 'suspended')->whereNotNull('email_verified_at')
        ->whereHas('profile', fn ($q) => $q->where('notify_weekly', true)->where(fn ($w) => $w->whereNull('last_digest_at')->orWhere('last_digest_at', '<', now()->subDays(6))))
        ->with('profile')->chunkById(200, function ($students) use (&$sent) {
            foreach ($students as $s) {
                $s->notify(new WeeklyDigestNotification(app(ParentReportService::class)->week($s)));
                $s->profile->forceFill(['last_digest_at' => now()])->save();
                $sent++;
            }
        });
    $this->info("Weekly digest sent to {$sent} students.");
})->purpose('Email the weekly progress digest to students who asked for it');

Schedule::call(fn () => Artisan::call('digest:weekly'))->weeklyOn(1, '09:00')->timezone('Asia/Kolkata')->name('digest-weekly');

Artisan::command('report:parents', function (ParentReportService $reports) {
    $sent = 0;
    User::query()->where('role', User::ROLE_STUDENT)->where('status', '!=', 'suspended')->whereNotNull('email_verified_at')
        ->whereHas('profile', fn ($q) => $q->where('parent_weekly_report', true)->whereNotNull('parent_email'))
        ->with('profile')->chunkById(200, function ($students) use (&$sent, $reports) {
            foreach ($students as $s) {
                Notification::route('mail', $s->profile->parent_email)
                    ->notify(new ParentReportNotification($s->name, $s->profile->parent_name, $reports->week($s), $reports->link($s)));
                $sent++;
            }
        });
    $this->info("Parent report sent for {$sent} students.");
})->purpose('Email the weekly progress report to parents students added in Settings');

Schedule::call(fn () => Artisan::call('report:parents'))->weeklyOn(0, '18:00')->timezone('Asia/Kolkata')->name('report-parents');

// Sign-ups never verified within 7 days are removed (their email can be used again).
Schedule::call(fn () => User::query()->where('role', User::ROLE_STUDENT)->whereNull('email_verified_at')->where('created_at', '<', now()->subDays(7))->delete())->daily()->name('prune-unverified-users');
