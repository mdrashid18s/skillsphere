<?php

namespace App\Listeners;

use App\Models\EmailFile;
use App\Services\Email\RichTextHtml;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Support\Facades\Log;

/**
 * Attaches the pictures an email asks for (`src="cid:…"`): the SkillSphere logo, the icon and the ones from the
 * template. An inline picture shows in Gmail/Outlook, unlike a link to the app server, which may be unreachable.
 */
class EmbedMailImages
{
    public const LOGO = 'skillsphere-logo';

    public function handle(MessageSending $event): void
    {
        $html = $event->message->getHtmlBody();
        if (! is_string($html)) {
            return;
        }
        $logo = self::logoPath();
        if (str_contains($html, 'src="cid:'.self::LOGO.'"') && $logo !== null) {
            $event->message->embedFromPath($logo, self::LOGO, 'image/png');
        }
        foreach (self::icons($html) as $cid => $path) {
            $event->message->embedFromPath($path, $cid, 'image/png');
        }
        foreach (self::files($html) as $file) {
            // A lost picture must not stop the email.
            if ($data = $file->disk()->get($file->path)) {
                $event->message->embed($data, RichTextHtml::cid($file->id), str_ends_with($file->path, '.png') ? 'image/png' : 'image/jpeg');
            } else {
                Log::warning('A picture of an email template is missing', ['file' => $file->id]);
            }
        }
    }

    /** The logo drawn for emails, or the website's own logo when it is missing. */
    public static function logoPath(): ?string
    {
        foreach ([resource_path('images/mail-logo.png'), base_path('../frontend/public/logo.png'), public_path('logo.png')] as $path) {
            if (is_file($path)) {
                return $path;
            }
        }

        return null;
    }

    /** The name of an icon in an email: a white one, or a dark one for a light square. */
    public static function icon(string $key, bool $light): string
    {
        return "mail-icon-{$key}-".($light ? 'light' : 'dark');
    }

    /** @return array<string, string> the icons in a finished email: name => file */
    public static function icons(string $html): array
    {
        preg_match_all('/src="cid:(mail-icon-([a-z-]+-(?:light|dark)))"/', $html, $found);

        return array_filter(array_combine($found[1], array_map(fn (string $name) => resource_path("images/mail-icons/{$name}.png"), $found[2])), is_file(...));
    }

    /** @return iterable<EmailFile> the uploaded pictures in a finished email */
    public static function files(string $html): iterable
    {
        preg_match_all('/src="cid:email-file-(\d+)"/', $html, $found);

        return $found[1] ? EmailFile::query()->where('kind', EmailFile::IMAGE)->findMany(array_unique($found[1])) : [];
    }
}
