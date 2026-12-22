<?php

namespace App\Services\Email;

use App\Models\EmailFile;
use App\Models\EmailTemplate;
use GdImage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Pictures and PDFs for the email templates. */
class EmailFileStore
{
    /** Twice the text column, so a picture is sharp on a phone and still small enough to send. */
    private const MAX_WIDTH = 1100;

    private const MAX_HEIGHT = 2200;

    public function __construct(private readonly EmailPictures $images) {}

    /** Redrawn as a JPG or PNG that every email program can show, without the hidden data of the camera. */
    public function image(UploadedFile $upload): EmailFile
    {
        $picture = $this->images->open($upload);
        $clear = $this->images->isTransparent($picture);
        $sized = $this->images->fit($picture, self::MAX_WIDTH, self::MAX_HEIGHT);
        [$width, $height] = [imagesx($sized), imagesy($sized)];

        $png = $clear ? $this->encode($sized, true) : null;
        $jpg = $clear ? null : $this->encode($sized, false);
        if ($jpg !== null && $upload->getMimeType() === 'image/png') {
            // Drawings and screenshots are cleaner, and often smaller, as a PNG.
            $sharp = $this->encode($sized, true);
            [$png, $jpg] = strlen($sharp) < 300_000 ? [$sharp, null] : [null, $jpg];
        }
        $path = 'email-images/'.Str::random(40).($png !== null ? '.png' : '.jpg');
        $file = new EmailFile(['kind' => EmailFile::IMAGE, 'path' => $path, 'name' => $this->name($upload, $png !== null ? 'png' : 'jpg'), 'size' => strlen($png ?? $jpg), 'width' => $width, 'height' => $height]);
        $file->disk()->put($path, $png ?? $jpg);
        $file->save();

        return $file;
    }

    public function pdf(UploadedFile $upload): EmailFile
    {
        if (! str_contains(substr((string) $upload->get(), 0, 1024), '%PDF-')) {
            throw ValidationException::withMessages(['file' => 'Use a PDF file.']);
        }

        return EmailFile::query()->create(['kind' => EmailFile::PDF, 'path' => $upload->store('email-pdfs', 'local'), 'name' => $this->name($upload, 'pdf'), 'size' => $upload->getSize()]);
    }

    /** Deletes what no template uses any more. New files are kept: their template may not be saved yet. */
    public function prune(): int
    {
        $old = EmailFile::query()->where('created_at', '<', now()->subDays((int) config('emails.keep_unused_files_days')))->get();
        $used = EmailTemplate::query()->get()->flatMap(fn (EmailTemplate $t) => $t->fileIds())->all();
        $unused = $old->whereNotIn('id', $used);
        foreach ($unused as $file) {
            $file->disk()->delete($file->path);
            $file->delete();
        }

        return $unused->count();
    }

    private function encode(GdImage $picture, bool $png): string
    {
        // A JPG has no see-through parts: draw it on a canvas without them.
        $canvas = $this->images->canvas($picture, imagesx($picture), imagesy($picture), $png);
        ob_start();
        $png ? imagepng($canvas, null, 9) : imagejpeg($canvas, null, 85);

        return (string) ob_get_clean();
    }

    /** The name people see, safe in an email and on any computer. */
    private function name(UploadedFile $upload, string $extension): string
    {
        $name = trim((string) preg_replace('/\s+/u', ' ', (string) preg_replace('/[\x00-\x1F\x7F\\\\\/:*?"<>|]+/u', ' ', pathinfo($upload->getClientOriginalName(), PATHINFO_FILENAME))));

        return Str::limit($name !== '' ? $name : 'File', 80, '').'.'.$extension;
    }
}
