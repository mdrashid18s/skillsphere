<?php

use App\Models\ActivityLog;
use App\Models\SkillScore;
use App\Models\TestAttempt;
use App\Models\User;
use App\Notifications\WeeklyDigestNotification;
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
                $week = $s->results()->where('created_at', '>=', now()->subDays(7))->orderBy('id')->get();
                $skill = SkillScore::query()->where('user_id', $s->id)->where('level', SkillScore::OVERALL)->value('score');
                $first = $week->first();
                $s->notify(new WeeklyDigestNotification([
                    'tests' => $week->count(),
                    'avgPercent' => $week->count() ? round($week->avg(fn ($r) => $r->max_score ? $r->score / $r->max_score * 100 : 0), 1) : 0.0,
                    'accuracy' => round((float) $week->avg('accuracy'), 1),
                    'skill' => $skill !== null ? (int) $skill : null,
                    'skillChange' => $first && $skill !== null ? (int) $skill - ((int) $first->overall_skill_score - (int) $first->skill_score_delta) : null,
                    'weak' => $week->flatMap(fn ($r) => $r->improvements ?? [])->map(fn ($x) => is_array($x) ? ($x['topic'] ?? '') : (string) $x)->filter()->countBy()->sortDesc()->keys()->take(3)->values()->all(),
                ]));
                $s->profile->forceFill(['last_digest_at' => now()])->save();
                $sent++;
            }
        });
    $this->info("Weekly digest sent to {$sent} students.");
})->purpose('Email the weekly progress digest to students who asked for it');

Schedule::call(fn () => Artisan::call('digest:weekly'))->weeklyOn(1, '09:00')->timezone('Asia/Kolkata')->name('digest-weekly');

// Sign-ups never verified within 7 days are removed (their email can be used again).
Schedule::call(fn () => User::query()->where('role', User::ROLE_STUDENT)->whereNull('email_verified_at')->where('created_at', '<', now()->subDays(7))->delete())->daily()->name('prune-unverified-users');
