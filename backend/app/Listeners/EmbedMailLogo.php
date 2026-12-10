<?php

namespace App\Listeners;

use Illuminate\Mail\Events\MessageSending;

/**
 * Attaches the SkillSphere logo inline to every email whose HTML asks for it (`cid:skillsphere-logo`).
 * An inline attachment shows in Gmail/Outlook, unlike a link to the app server, which may be unreachable.
 */
class EmbedMailLogo
{
    public const CID = 'skillsphere-logo';

    public function handle(MessageSending $event): void
    {
        $email = $event->message;
        $html = $email->getHtmlBody();
        $mailLogo = resource_path('images/mail-logo.png');
        $frontendLogo = base_path('../frontend/public/logo.png');
        $path = is_file($mailLogo) ? $mailLogo : $frontendLogo;
        if (! is_file($path)) {
            $path = public_path('logo.png');
        }

        if (! is_string($html) || ! str_contains($html, 'cid:'.self::CID) || ! is_file($path)) {
            return;
        }

        $email->embedFromPath($path, self::CID, 'image/png');
    }
}
