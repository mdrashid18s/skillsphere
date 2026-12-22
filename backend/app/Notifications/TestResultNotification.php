<?php

namespace App\Notifications;

use App\Models\TestAttempt;
use App\Services\Email\EmailBuilder;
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
        $percent = $r->max_score ? round($r->score / $r->max_score * 100, 1) : 0;
        $improve = collect($r->improvements ?? [])->take(3)->implode(', ');

        return app(EmailBuilder::class)->message(
            'test_result',
            ['name' => (string) strtok((string) $notifiable->name, ' '), 'test' => (string) $attempt->test->title, 'score' => "{$r->score} / {$r->max_score}", 'percent' => "{$percent}%"],
            [
                'Correct' => (string) $r->correct,
                'Wrong' => (string) $r->incorrect,
                'Skipped' => (string) $r->unattempted,
                'Skill score' => $r->overall_skill_score.($r->skill_score_delta ? sprintf(' (%+d)', $r->skill_score_delta) : ''),
                'Practise next' => $improve,
            ],
            url: EmailBuilder::link('/results/'.$attempt->public_id),
        );
    }
}
