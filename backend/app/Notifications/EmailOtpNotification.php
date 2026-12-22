<?php

namespace App\Notifications;

use App\Services\Authentication\OtpService;
use App\Services\Email\EmailBuilder;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sends a 6-digit code: email verification at sign-up, or a password reset (Settings → Email Templates). */
class EmailOtpNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(private readonly string $code, private readonly int $ttlMinutes, private readonly string $purpose = OtpService::VERIFY) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return app(EmailBuilder::class)->message(
            $this->purpose === OtpService::RESET ? 'password_code' : 'verify_code',
            ['name' => (string) strtok((string) ($notifiable->name ?? ''), ' '), 'minutes' => (string) $this->ttlMinutes],
            code: $this->code,
        );
    }
}
