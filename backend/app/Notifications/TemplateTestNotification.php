<?php

namespace App\Notifications;

use App\Models\EmailTemplate;
use App\Services\Email\EmailBuilder;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** A template with made-up values, for the admin who is editing it. */
class TemplateTestNotification extends Notification
{
    public function __construct(public readonly EmailTemplate $template) {}

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = app(EmailBuilder::class)->sample($this->template);

        return $mail->subject('[Test] '.$mail->subject);
    }
}
