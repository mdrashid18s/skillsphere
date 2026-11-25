<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Monday morning summary of the last 7 days (Settings → "Weekly progress digest"). */
class WeeklyDigestNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  array{tests: int, avgPercent: float, accuracy: float, skill: ?int, skillChange: ?int, weak: list<string>}  $week
     */
    public function __construct(private readonly array $week) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $w = $this->week;
        $url = rtrim((string) config('app.frontend_url'), '/');
        $mail = (new MailMessage)->subject('Your week on SkillSphere')->greeting('Hi '.strtok($notifiable->name, ' ').',');

        if ($w['tests'] === 0) {
            return $mail->line('You did not take a test this week. One test a week keeps your skill score moving.')
                ->action('Take a test', $url.'/test/start')
                ->line('You can turn this weekly email off in Settings.');
        }

        $mail->line("This week you took **{$w['tests']}** ".($w['tests'] === 1 ? 'test' : 'tests').", averaging **{$w['avgPercent']}%** of marks with {$w['accuracy']}% accuracy.");
        if ($w['skill'] !== null) {
            $mail->line("Skill score: **{$w['skill']}**".($w['skillChange'] ? sprintf(' (%+d this week)', $w['skillChange']) : ''));
        }
        if ($w['weak']) {
            $mail->line('Topics to practise: '.implode(', ', $w['weak']).'.');
        }

        return $mail->action('Open my dashboard', $url.'/dashboard')->line('You can turn this weekly email off in Settings.');
    }
}
