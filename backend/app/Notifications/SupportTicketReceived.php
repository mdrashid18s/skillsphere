<?php

namespace App\Notifications;

use App\Models\SupportTicket;
use App\Services\Email\EmailBuilder;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Emails the super admin when a student raises a ticket or writes again in one. */
class SupportTicketReceived extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  bool  $isNew  a new ticket (true) or a new student reply (false)
     */
    public function __construct(
        public readonly SupportTicket $ticket,
        public readonly string $body,
        public readonly bool $isNew = true,
    ) {}

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $t = $this->ticket->loadMissing('user');
        $topic = ContactMessageReceived::TOPIC_LABELS[$t->category] ?? (string) $t->category;
        $student = $t->user;

        return app(EmailBuilder::class)->message(
            'support_ticket',
            ['kind' => $this->isNew ? 'query' : 'reply', 'number' => (string) $t->number(), 'subject' => (string) $t->subject, 'name' => (string) $student?->name],
            ['Student' => $student?->name, 'Email' => $student?->email, 'Mobile' => ContactMessageReceived::mobile($student?->mobile), 'Topic' => $topic, 'Message' => $this->body],
            url: EmailBuilder::link('/dashboard/messages?ticket='.$t->id),
        );
    }
}
