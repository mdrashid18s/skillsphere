<?php

namespace App\Notifications;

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
        $dayText = $this->days === 1 ? '1-day' : "{$this->days}-day";
        $timeText = $this->hoursLeft <= 1 ? 'less than 1 hour' : "about {$this->hoursLeft} hours";
        $url = rtrim((string) config('app.frontend_url'), '/');

        return (new MailMessage)
            ->subject("Keep your {$dayText} streak alive on SkillSphere")
            ->greeting('Hi '.strtok($notifiable->name, ' ').',')
            ->line("Your **{$dayText} practice streak** has **{$timeText}** left before it resets.")
            ->line('Complete any short test now to extend your streak by another 30 hours.')
            ->action('Take a quick test', $url.'/test/start')
            ->line('You can turn streak reminder emails off in Settings.');
    }
}
