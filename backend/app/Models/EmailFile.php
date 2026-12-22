<?php

namespace App\Models;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

/** A picture or a PDF that was uploaded for the email templates. Templates point to it by id. */
class EmailFile extends Model
{
    public const IMAGE = 'image';

    public const PDF = 'pdf';

    protected $fillable = ['kind', 'path', 'name', 'size', 'width', 'height'];

    /** Pictures are seen by everyone who gets the email; a PDF has no public address. */
    public function disk(): Filesystem
    {
        return Storage::disk($this->kind === self::IMAGE ? 'public' : 'local');
    }

    public function url(): ?string
    {
        return $this->kind === self::IMAGE ? $this->disk()->url($this->path) : null;
    }

    /** @return array<string, mixed> */
    public function describe(): array
    {
        return $this->only('id', 'kind', 'name', 'size', 'width', 'height') + ['url' => $this->url()];
    }
}
