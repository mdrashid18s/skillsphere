<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Weekly (or on-demand) progress email to the parent a student added in Settings. */
class ParentReportNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  array{tests: int, avgPercent: float, accuracy: float, skill: ?int, skillChange: ?int, weak: list<string>}  $week
     */
    public function __construct(
        private readonly string $studentName,
        private readonly ?string $parentName,
        private readonly array $week,
        private readonly string $link,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $w = $this->week;
        $first = strtok($this->studentName, ' ');
        $mail = (new MailMessage)
            ->subject("{$first}'s week on SkillSphere")
            ->greeting($this->parentName ? "Hello {$this->parentName}," : 'Hello,');

        if ($w['tests'] === 0) {
            $mail->line("{$first} did not take a test in the last 7 days. One test a week keeps practice regular.");
        } else {
            $mail->line("In the last 7 days {$first} took **{$w['tests']}** ".($w['tests'] === 1 ? 'test' : 'tests').", scoring **{$w['avgPercent']}%** of marks on average with {$w['accuracy']}% accuracy.");
            if ($w['skill'] !== null) {
                $mail->line("Skill score: **{$w['skill']}** out of 1000".($w['skillChange'] ? sprintf(' (%+d this week)', $w['skillChange']) : '').'.');
            }
            if ($w['weak']) {
                $mail->line('Topics that need more practice: '.implode(', ', $w['weak']).'.');
            }
        }

        return $mail->action('See the full progress report', $this->link)
            ->line("You receive this because {$first} added your email for progress reports on SkillSphere. If you don't know this student, you can ignore this email.");
    }
}
