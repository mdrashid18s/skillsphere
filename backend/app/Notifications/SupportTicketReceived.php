<?php

namespace App\Notifications;

use App\Models\SupportTicket;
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
        $topic = ContactMessageReceived::TOPIC_LABELS[$t->category] ?? $t->category;
        $student = $t->user;

        return (new MailMessage)
            ->subject(($this->isNew ? 'New query' : 'New reply')." #{$t->number()}: {$t->subject}")
            ->greeting($this->isNew ? 'A student raised a query' : 'A student replied to a query')
            ->line("**Student:** {$student?->name} ({$student?->email})".($student?->mobile ? " · {$student->mobile}" : ''))
            ->line("**Topic:** {$topic}")
            ->line("**Subject:** {$t->subject}")
            ->line('**Message:**')
            ->line($this->body)
            ->action('Open the query', rtrim((string) config('app.frontend_url'), '/').'/super-admin/messages?ticket='.$t->id);
    }
}
