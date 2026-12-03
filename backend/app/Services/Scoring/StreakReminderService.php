<?php

namespace App\Services\Scoring;

use App\Models\User;
use App\Notifications\StreakReminderNotification;
use Carbon\CarbonImmutable;

/**
 * Finds students whose active practice streak is nearing expiry and queues at most
 * one reminder (in-app bell + optional email) per test window.
 */
final class StreakReminderService
{
    /** Remind when <= 8 counted hours remain before the 30-hour deadline. */
    public const REMIND_WITHIN_SECONDS = 8 * 3600;

    public function sendDueReminders(?CarbonImmutable $now = null): int
    {
        $now ??= CarbonImmutable::now();
        $sent = 0;

        User::query()
            ->where('role', User::ROLE_STUDENT)
            ->where('status', '!=', 'suspended')
            ->whereNotNull('email_verified_at')
            ->whereHas('results')
            ->with('profile')
            ->chunkById(200, function ($students) use ($now, &$sent) {
                foreach ($students as $student) {
                    if ($this->remindIfDue($student, $now)) {
                        $sent++;
                    }
                }
            });

        return $sent;
    }

    public function remindIfDue(User $student, ?CarbonImmutable $now = null): bool
    {
        $now ??= CarbonImmutable::now();
        $times = $student->results()->orderBy('created_at')->pluck('created_at')->all();
        $summary = StreakService::summarize($times, $now);

        if (! $summary['isActive'] || $summary['restDayToday']) {
            return false;
        }
        if ($summary['secondsLeft'] <= 0 || $summary['secondsLeft'] > self::REMIND_WITHIN_SECONDS) {
            return false;
        }

        $profile = $student->profile()->firstOrCreate(['user_id' => $student->id]);
        $lastTestAt = $summary['lastTestAt'] ? CarbonImmutable::parse($summary['lastTestAt']) : null;
        if ($profile->last_streak_reminder_at && $lastTestAt && $profile->last_streak_reminder_at->gte($lastTestAt)) {
            return false;
        }

        $hoursLeft = max(1, (int) ceil($summary['secondsLeft'] / 3600));
        $sendEmail = (bool) ($profile->notify_streak ?? true);

        $student->notify(new StreakReminderNotification($summary['days'], $hoursLeft, $sendEmail));
        $profile->forceFill(['last_streak_reminder_at' => $now])->save();

        return true;
    }
}
