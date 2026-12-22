<?php

use App\Http\Controllers\ParentReportController;
use App\Models\ActivityLog;
use App\Models\TestAttempt;
use App\Models\User;
use App\Notifications\WeeklyDigestNotification;
use App\Services\Email\EmailFileStore;
use App\Services\Scoring\ParentReportService;
use App\Services\Scoring\StreakReminderService;
use App\Services\Subscriptions\RazorpaySyncService;
use App\Services\Testing\AttemptService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;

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

/*
| Practice streak reminders: hourly check for students whose active streak has <= 8 counted hours left.
*/
Artisan::command('streak:remind', function (StreakReminderService $reminders) {
    $sent = $reminders->sendDueReminders();
    $this->info("Streak reminders sent to {$sent} students.");
})->purpose('Send in-app and email streak reminders before active streaks expire');

Schedule::call(fn () => Artisan::call('streak:remind'))->hourly()->name('streak-remind')->withoutOverlapping();

// Parent reports are sent by the super admin from Students → a student (PDF on WhatsApp), not by email.
// The PDFs behind those WhatsApp links are deleted once the link has expired.
Schedule::call(function () {
    $disk = Storage::disk('local');
    $cutoff = now()->subDays(ParentReportController::PDF_DAYS)->getTimestamp();
    foreach ($disk->files(ParentReportController::PDF_DIR) as $file) {
        if ($disk->lastModified($file) < $cutoff) {
            $disk->delete($file);
        }
    }
})->daily()->name('prune-parent-report-pdfs');

// Pictures and PDFs uploaded for email templates that no template uses any more (kept a week for unsaved work).
Artisan::command('email-files:prune', function (EmailFileStore $files) {
    $this->info('Deleted '.$files->prune().' unused email files.');
})->purpose('Delete email-template pictures and PDFs that no template uses');

Schedule::call(fn () => Artisan::call('email-files:prune'))->daily()->name('prune-email-files');

// Sign-ups not verified with the OTP within 24 hours are removed for good (their email can be used again).
Schedule::call(fn () => User::query()->where('role', User::ROLE_STUDENT)->whereNull('email_verified_at')->where('created_at', '<', now()->subDay())->delete())->hourly()->name('prune-unverified-users');

/*
| Periodic Razorpay synchronization for pending payments (interval configurable via RAZORPAY_SYNC_CRON).
| Updates local payment records, activates captured subscriptions and skips finalized transactions.
*/
Artisan::command('payments:sync-razorpay', function (RazorpaySyncService $sync) {
    $res = $sync->syncPending(null, 'cron');
    $this->info("Razorpay sync: checked={$res['checked']}, updated={$res['updated']}, pending={$res['stillPending']}, failed={$res['failedToSync']}.");
})->purpose('Synchronize pending Razorpay payments with Razorpay API');

Schedule::call(fn () => Artisan::call('payments:sync-razorpay'))
    ->cron((string) config('services.razorpay.sync_cron', '*/5 * * * *'))
    ->name('payments-sync-razorpay')
    ->withoutOverlapping();

/*
| Shared hosting (QUEUE_WORK_IN_SCHEDULER=true): no queue worker runs all the time, so the every-minute
| cron works through the queue here, in-process, until it is empty (at most 50 seconds). Kept last so
| the other tasks of the minute run first.
*/
Schedule::call(fn () => Artisan::call('queue:work', ['--stop-when-empty' => true, '--max-time' => 50, '--tries' => 3]))
    ->everyMinute()
    ->name('queue-work-in-scheduler')
    ->withoutOverlapping(5)
    ->when(fn (): bool => (bool) config('queue.work_in_scheduler'));
