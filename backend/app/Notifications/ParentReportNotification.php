<?php

namespace App\Notifications;

use App\Services\Email\EmailBuilder;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * The child's progress report, emailed to the parent with the PDF attached. Sent when the super
 * admin presses "Send <child>'s report" (Students → a student), at the same time as the WhatsApp message.
 * The wording is chosen in Settings → Email Templates; the numbers and the PDF are always put in.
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
        $parent = trim((string) $this->parentName);

        return app(EmailBuilder::class)->message(
            'parent_report',
            ['parent' => $parent !== '' ? ucwords($parent) : 'there', 'child' => ucfirst((string) strtok($this->childName, ' '))],
            WeeklyDigestNotification::details($this->week),
            url: $this->reportUrl,
        )->attach($this->pdfPath, ['as' => $this->pdfName, 'mime' => 'application/pdf']);
    }
}
