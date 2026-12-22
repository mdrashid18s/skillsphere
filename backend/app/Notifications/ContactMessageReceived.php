<?php

namespace App\Notifications;

use App\Models\ContactMessage;
use App\Services\Email\EmailBuilder;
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
        $topic = self::TOPIC_LABELS[$m->topic] ?? (string) $m->topic;

        return app(EmailBuilder::class)->message(
            'contact_message',
            ['name' => (string) $m->name, 'topic' => $topic],
            ['From' => $m->name, 'Email' => $m->email, 'Mobile' => self::mobile($m->phone), 'Topic' => $topic, 'Message' => $m->message],
            url: EmailBuilder::link('/dashboard/messages'),
        )->replyTo($m->email, $m->name);
    }

    /** A stored 10-digit mobile as people read it: +91 98765 43210. */
    public static function mobile(?string $mobile): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $mobile);

        return strlen((string) $digits) === 10 ? '+91 '.substr($digits, 0, 5).' '.substr($digits, 5) : ($mobile ?: null);
    }
}
