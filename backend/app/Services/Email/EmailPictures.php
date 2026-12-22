<?php

namespace App\Services\Email;

use GdImage;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

/**
 * An uploaded picture is drawn again before it is saved. That turns phone photos upright, makes them no
 * bigger than they are shown, and leaves out the hidden camera data (EXIF: GPS position, phone model).
 */
class EmailPictures
{
    /** The upload as a picture, turned the way the phone meant it. */
    public function open(UploadedFile $upload, string $field = 'file'): GdImage
    {
        $picture = @imagecreatefromstring((string) $upload->get());
        if (! $picture) {
            throw ValidationException::withMessages([$field => "This picture can't be opened. Try another one."]);
        }

        return $this->upright($picture, $upload);
    }

    /** Smaller when it is bigger than the box; never made bigger. */
    public function fit(GdImage $picture, int $maxWidth, int $maxHeight, bool $keepClear = true): GdImage
    {
        $scale = min(1, $maxWidth / imagesx($picture), $maxHeight / imagesy($picture));
        [$width, $height] = [max(1, (int) round(imagesx($picture) * $scale)), max(1, (int) round(imagesy($picture) * $scale))];

        return $this->canvas($picture, $width, $height, $keepClear);
    }

    /** Does any part of the picture let the background show through? */
    public function isTransparent(GdImage $picture): bool
    {
        $small = $this->canvas($picture, 60, 60, true);
        for ($x = 0; $x < 60; $x++) {
            for ($y = 0; $y < 60; $y++) {
                if ((imagecolorat($small, $x, $y) >> 24 & 0x7F) > 2) {
                    return true;
                }
            }
        }

        return false;
    }

    public function canvas(GdImage $picture, int $width, int $height, bool $keepClear): GdImage
    {
        $canvas = imagecreatetruecolor($width, $height);
        imagealphablending($canvas, false);
        imagesavealpha($canvas, $keepClear);
        if (! $keepClear) {
            // A JPG has no see-through parts: they become white, not black.
            imagefill($canvas, 0, 0, (int) imagecolorallocate($canvas, 255, 255, 255));
            imagealphablending($canvas, true);
        }
        imagecopyresampled($canvas, $picture, 0, 0, 0, 0, $width, $height, imagesx($picture), imagesy($picture));

        return $canvas;
    }

    /** A phone stores "turn me" next to the photo instead of turning it. */
    private function upright(GdImage $picture, UploadedFile $upload): GdImage
    {
        $exif = $upload->getMimeType() === 'image/jpeg' && function_exists('exif_read_data') ? @exif_read_data($upload->getRealPath()) : false;
        $turn = [3 => 180, 6 => -90, 8 => 90][$exif['Orientation'] ?? 1] ?? 0;

        return $turn ? (imagerotate($picture, $turn, 0) ?: $picture) : $picture;
    }
}
