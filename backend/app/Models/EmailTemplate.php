<?php

namespace App\Models;

use App\Services\Email\RichText;
use Database\Factories\EmailTemplateFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

/**
 * One look and wording of one of SkillSphere's emails (config/emails.php).
 * heading, body and note are RichText; attachments are EmailFile ids.
 */
class EmailTemplate extends Model
{
    /** @use HasFactory<EmailTemplateFactory> */
    use HasFactory;

    /** `file` null is the SkillSphere logo; size (height in pixels) and align null are the design's own. */
    public const LOGO = ['file' => null, 'size' => null, 'align' => null, 'name' => true];

    protected $fillable = ['email', 'name', 'design', 'color', 'icon', 'font', 'logo', 'subject', 'heading', 'body', 'note', 'button', 'attachments', 'active'];

    protected $attributes = ['font' => 'system'];

    protected function casts(): array
    {
        return ['active' => 'boolean', 'logo' => 'array', 'heading' => 'array', 'body' => 'array', 'note' => 'array', 'attachments' => 'array'];
    }

    /** @return array{file: ?int, size: ?int, align: ?string, name: bool} */
    public function logoSettings(): array
    {
        return ($this->logo ?? []) + self::LOGO;
    }

    /** @return list<int> every picture and PDF it uses */
    public function fileIds(): array
    {
        return array_values(array_unique([...array_filter([$this->logoSettings()['file']]), ...RichText::files($this->body), ...RichText::files($this->note), ...($this->attachments ?? [])]));
    }
}
