<?php

namespace App\Notifications;

use App\Services\Email\EmailBuilder;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Monday morning summary of the last 7 days (Settings → "Weekly progress digest"). A week without a test gets
 * the reminder email instead; both are chosen in Settings → Email Templates.
 */
class WeeklyDigestNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  array{tests: int, avgPercent: float, accuracy: float, overall?: ?float, overallChange?: ?float, weak: list<string>}  $week
     */
    public function __construct(private readonly array $week) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $w = $this->week;
        $name = (string) strtok((string) $notifiable->name, ' ');
        $emails = app(EmailBuilder::class);

        if ($w['tests'] === 0) {
            return $emails->message('weekly_no_tests', ['name' => $name], url: EmailBuilder::link('/test/start'));
        }

        return $emails->message(
            'weekly_digest',
            ['name' => $name, 'tests' => $w['tests'].' '.($w['tests'] === 1 ? 'test' : 'tests'), 'average' => $w['avgPercent'].'%'],
            self::details($w),
            url: EmailBuilder::link('/dashboard'),
        );
    }

    /**
     * The numbers of the week, as rows under the text (also used in the parent report).
     *
     * @param  array{tests: int, avgPercent: float, overall?: ?float, overallChange?: ?float, weak: list<string>}  $w
     * @return array<string, ?string>
     */
    public static function details(array $w): array
    {
        $overall = ($w['overall'] ?? null) === null ? null : $w['overall'].'%'.(! empty($w['overallChange']) ? sprintf(' (%+.1f points this week)', $w['overallChange']) : '');

        return [
            'Tests this week' => (string) $w['tests'],
            'Average marks' => $w['tests'] > 0 ? $w['avgPercent'].'%' : null,
            'Overall percentage' => $overall,
            'Topics to practise' => $w['weak'] ? implode(', ', $w['weak']) : null,
        ];
    }
}
