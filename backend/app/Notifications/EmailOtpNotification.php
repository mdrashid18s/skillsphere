<?php

namespace App\Notifications;

use App\Services\Authentication\OtpService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sends a 6-digit code: email verification at sign-up, or a password reset. */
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
        $reset = $this->purpose === OtpService::RESET;

        return (new MailMessage)
            ->subject($reset ? 'Reset your SkillSphere password' : 'Your SkillSphere verification code')
            ->greeting('Hi '.strtok($notifiable->name, ' ').',')
            ->line($reset ? 'Use this code to set a new password:' : 'Use this code to verify your email address:')
            ->line("**{$this->code}**")
            ->line($reset
                ? "It expires in {$this->ttlMinutes} minutes. If you didn't ask to reset your password, you can ignore this email — your password stays the same."
                : "It expires in {$this->ttlMinutes} minutes. If you didn't sign up, you can ignore this email.");
    }
}
