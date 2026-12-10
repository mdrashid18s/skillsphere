<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class QuestionOption extends Model
{
    public $timestamps = false;

    protected $fillable = ['question_id', 'label', 'text', 'text_html', 'text_hi', 'image_path', 'is_correct'];

    /** is_correct must never leave the server during an attempt. */
    protected $hidden = ['is_correct'];

    protected function casts(): array
    {
        return ['is_correct' => 'boolean'];
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    /** Public URL of the option's image (null when it has none). */
    public function imageUrl(): ?string
    {
        return $this->image_path ? Storage::disk('public')->url($this->image_path) : null;
    }
}
