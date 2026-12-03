<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * The child's progress report, emailed to the parent with the PDF attached. Sent when the super
 * admin presses "Send <child>'s report" (Students → a student), at the same time as the WhatsApp message.
 */
class ParentReportNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  array{tests: int, avgPercent: float, accuracy: float, overall?: ?float, overallChange?: ?float, weak: list<string>}  $week
     */
    public function __construct(
        private readonly string $childName,
        private readonly ?string $parentName,
        private readonly array $week,
        private readonly string $pdfPath,
        private readonly string $pdfName,
        private readonly string $reportUrl,
    ) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $first = ucfirst((string) strtok($this->childName, ' '));
        $w = $this->week;
        $mail = (new MailMessage)
            ->subject("{$first}'s progress report · SkillSphere")
            ->greeting('Hello'.($this->parentName ? ' '.ucwords($this->parentName) : '').',')
            ->line("Here is {$first}'s latest progress report from SkillSphere. The full report is attached as a PDF.");

        if ($w['tests'] > 0) {
            $mail->line("This week {$first} took **{$w['tests']}** ".($w['tests'] === 1 ? 'test' : 'tests').", averaging **{$w['avgPercent']}%** of marks.");
        } else {
            $mail->line("{$first} did not take a test this week. One test a week keeps the progress moving.");
        }
        if (($w['overall'] ?? null) !== null) {
            $mail->line("Overall percentage: **{$w['overall']}%** across all tests".(! empty($w['overallChange']) ? sprintf(' (%+.1f points this week)', $w['overallChange']) : '').'.');
        }
        if ($w['weak']) {
            $mail->line('Topics to practise: '.implode(', ', $w['weak']).'.');
        }

        return $mail
            ->action('Open the report', $this->reportUrl)
            ->line('Only study numbers are shared in this report.')
            ->attach($this->pdfPath, ['as' => $this->pdfName, 'mime' => 'application/pdf']);
    }
}
