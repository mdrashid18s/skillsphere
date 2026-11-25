<?php

namespace App\Notifications;

use App\Models\TestAttempt;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sent after a test is submitted (Settings → "Email me my results"). */
class TestResultNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(private readonly int $attemptId) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $attempt = TestAttempt::query()->with('result', 'test')->findOrFail($this->attemptId);
        $r = $attempt->result;
        $url = rtrim((string) config('app.frontend_url'), '/').'/results/'.$attempt->public_id;
        $percent = $r->max_score ? round($r->score / $r->max_score * 100, 1) : 0;

        $mail = (new MailMessage)
            ->subject("Your result: {$attempt->test->title}")
            ->greeting('Hi '.strtok($notifiable->name, ' ').',')
            ->line("You scored **{$r->score} / {$r->max_score}** ({$percent}%) in {$attempt->test->title}.")
            ->line("Correct: {$r->correct} · Wrong: {$r->incorrect} · Skipped: {$r->unattempted} · Accuracy: {$r->accuracy}%")
            ->line("Skill score: **{$r->overall_skill_score}**".($r->skill_score_delta ? sprintf(' (%+d)', $r->skill_score_delta) : ''));

        $improve = collect($r->improvements ?? [])->take(3)->implode(', ');
        if ($improve !== '') {
            $mail->line("Practise next: {$improve}.");
        }

        return $mail->action('See full analysis', $url)
            ->line('You can turn these emails off in Settings.');
    }
}
