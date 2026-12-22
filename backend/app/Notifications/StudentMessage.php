<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

/**
 * An in-app message shown under the bell in the student portal
 * (package approved / rejected / refunded, a reported question fixed …).
 */
class StudentMessage extends Notification
{
    use Queueable;

    /**
     * @param  string  $kind  package | report | result | streak | support | info
     * @param  string|null  $link  page in the student portal, e.g. /subscription
     */
    public function __construct(
        private readonly string $kind,
        private readonly string $title,
        private readonly string $body,
        private readonly ?string $link = null,
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /** @return array<string, string|null> */
    public function toArray(object $notifiable): array
    {
        return ['kind' => $this->kind, 'title' => $this->title, 'body' => $this->body, 'link' => $this->link];
    }
}
