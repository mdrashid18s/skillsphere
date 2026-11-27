<?php

namespace App\Notifications;

use App\Models\ContactMessage;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Emails the super admin a new Contact us message; replying to the email answers the sender. */
class ContactMessageReceived extends Notification implements ShouldQueue
{
    use Queueable;

    public const TOPIC_LABELS = [
        'general' => 'General question',
        'payment' => 'Payment or package',
        'technical' => 'Technical problem',
        'content' => 'Question or content issue',
        'other' => 'Other',
    ];

    public function __construct(public readonly ContactMessage $contactMessage) {}

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $m = $this->contactMessage;
        $topic = self::TOPIC_LABELS[$m->topic] ?? $m->topic;

        return (new MailMessage)
            ->subject("New message: {$topic} — {$m->name}")
            ->replyTo($m->email, $m->name)
            ->greeting('New Contact us message')
            ->line("**From:** {$m->name} ({$m->email})".($m->phone ? " · {$m->phone}" : ''))
            ->line("**Topic:** {$topic}")
            ->line('**Message:**')
            ->line($m->message)
            ->action('Open messages', rtrim((string) config('app.frontend_url'), '/').'/super-admin/messages')
            ->line('Reply to this email to answer them directly.');
    }
}
