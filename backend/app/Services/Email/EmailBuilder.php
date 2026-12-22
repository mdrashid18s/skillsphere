<?php

namespace App\Services\Email;

use App\Listeners\EmbedMailImages;
use App\Models\EmailFile;
use App\Models\EmailTemplate;
use Illuminate\Mail\Attachment;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Facades\Log;

/**
 * Turns a template and the real values into an email. Everything a person typed is escaped, and the
 * code, details and link always come from the system, whatever the template says.
 */
class EmailBuilder
{
    /**
     * The email with the template chosen in the admin panel.
     *
     * @param  array<string, string>  $values  for the {placeholders} of this email
     * @param  array<string, ?string>  $details  rows under the text; empty ones are left out
     */
    public function message(string $email, array $values, array $details = [], ?string $code = null, ?string $url = null): MailMessage
    {
        $template = EmailTemplate::query()->where('email', $email)->where('active', true)->first() ?? $this->starter($email);

        return $this->build($template, $values, $details, $code, $url);
    }

    /** The same email with made-up values, to look at. */
    public function sample(EmailTemplate $template): MailMessage
    {
        $sample = config("emails.types.{$template->email}.sample");

        return $this->build($template, $sample['values'], $sample['details'], $sample['code'] ?? null, isset($sample['path']) ? self::link($sample['path']) : null);
    }

    /** A page of the website ("/dashboard/messages") as a full address for an email. */
    public static function link(string $path): string
    {
        return rtrim((string) config('app.frontend_url'), '/').'/'.ltrim($path, '/');
    }

    /** @return array{subject: string, html: string} for a browser, which can't show an attached picture */
    public function preview(EmailTemplate $template): array
    {
        $mail = $this->sample($template);
        $html = (string) $mail->render();
        foreach (array_filter([EmbedMailImages::LOGO => EmbedMailImages::logoPath()]) + EmbedMailImages::icons($html) as $cid => $path) {
            $html = str_replace('src="cid:'.$cid.'"', 'src="data:image/png;base64,'.base64_encode((string) file_get_contents($path)).'"', $html);
        }
        foreach (EmbedMailImages::files($html) as $file) {
            $html = str_replace('src="cid:'.RichTextHtml::cid($file->id).'"', 'src="'.e($file->url()).'"', $html);
        }

        return ['subject' => $mail->subject, 'html' => $html];
    }

    /** The wording and look an email starts with. */
    public function starter(string $email): EmailTemplate
    {
        $type = config("emails.types.{$email}");
        $text = $type['text'];

        return new EmailTemplate([...$text, 'heading' => RichText::fromText($text['heading']), 'body' => RichText::fromText($text['body']), 'note' => RichText::fromText($text['note']), 'email' => $email, 'name' => 'New template', 'design' => $type['design'], 'color' => $type['color'], 'icon' => $type['icon']]);
    }

    /** @return list<string> the {words} of a text that this email does not know */
    public static function unknownPlaceholders(string $email, string $text): array
    {
        preg_match_all('/\{([^{}]*)\}/', $text, $found);

        return array_values(array_diff(array_unique(array_map(trim(...), $found[1])), array_keys(config("emails.types.{$email}.placeholders"))));
    }

    /**
     * @param  array<string, string>  $values
     * @param  array<string, ?string>  $details
     */
    private function build(EmailTemplate $t, array $values, array $details, ?string $code, ?string $url): MailMessage
    {
        $type = config("emails.types.{$t->email}");
        $design = array_key_exists($t->design, config('emails.designs')) ? $t->design : array_key_first(config('emails.designs'));
        $subject = trim((string) preg_replace('/\s+/u', ' ', self::fill($t->subject, $values)));

        $mail = (new MailMessage)->subject($subject)->view(['html' => "mail.designs.{$design}", 'text' => 'mail.text'], ['mail' => [
            'subject' => $subject,
            'heading' => new RichTextHtml($t->heading, $values),
            'body' => new RichTextHtml($t->body, $values),
            'note' => new RichTextHtml($t->note, $values),
            'code' => $code,
            'details' => array_filter($details, fn (?string $v) => $v !== null && $v !== ''),
            'button' => $url ? ($t->button ?: $type['text']['button']) : null,
            'url' => $url,
            'color' => Palette::of($t->color),
            'icon' => config("emails.icons.{$t->icon}") ? $t->icon : null,
            'font' => config("emails.fonts.{$t->font}") ?? config('emails.fonts.system'),
            'logo' => $this->logo($t),
        ]]);
        foreach ($t->attachments ? EmailFile::query()->where('kind', EmailFile::PDF)->findMany($t->attachments)->sortBy(fn (EmailFile $f) => array_search($f->id, $t->attachments, true)) : [] as $file) {
            // A lost file must not stop the email.
            if ($file->disk()->exists($file->path)) {
                $mail->attach(Attachment::fromStorageDisk('local', $file->path)->as($file->name)->withMime('application/pdf'));
            } else {
                Log::warning('A PDF of an email template is missing', ['file' => $file->id]);
            }
        }

        return $mail;
    }

    /** @return array{src: string, ratio: float, own: bool, size: ?int, align: ?string, name: bool} */
    private function logo(EmailTemplate $t): array
    {
        $settings = $t->logoSettings();
        $file = $settings['file'] ? EmailFile::query()->where('kind', EmailFile::IMAGE)->find($settings['file']) : null;

        return ['src' => 'cid:'.($file ? RichTextHtml::cid($file->id) : EmbedMailImages::LOGO), 'ratio' => $file ? $file->width / $file->height : 1.0, 'own' => $file !== null] + $settings;
    }

    /** The real values in a text. They go in last, so a {word} in a value stays as it is. @param array<string, string> $values */
    public static function fill(string $text, array $values): string
    {
        return (string) preg_replace_callback('/\{([^{}]*)\}/', fn (array $m) => $values[trim($m[1])] ?? '', $text);
    }
}
