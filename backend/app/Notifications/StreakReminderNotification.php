<?php

namespace App\Notifications;

use App\Services\Email\EmailBuilder;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Reminds a student (in-app bell + optional email) before their active practice streak expires.
 */
class StreakReminderNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly int $days,
        private readonly int $hoursLeft,
        private readonly bool $sendEmail = true,
    ) {}

    public function via(object $notifiable): array
    {
        return $this->sendEmail ? ['database', 'mail'] : ['database'];
    }

    /** @return array<string, string|null> */
    public function toArray(object $notifiable): array
    {
        $dayText = $this->days === 1 ? '1-day' : "{$this->days}-day";
        $timeText = $this->hoursLeft <= 1 ? 'less than 1 hour left' : "about {$this->hoursLeft} hours left";

        return [
            'kind' => 'streak',
            'title' => "Save your {$dayText} streak!",
            'body' => "You have {$timeText} to complete one test and keep your streak alive.",
            'link' => '/test/start',
        ];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return app(EmailBuilder::class)->message(
            'streak_reminder',
            [
                'name' => (string) strtok((string) $notifiable->name, ' '),
                'streak' => "{$this->days}-day",
                'time' => $this->hoursLeft <= 1 ? 'less than 1 hour' : "about {$this->hoursLeft} hours",
            ],
            url: EmailBuilder::link('/test/start'),
        );
    }
}
