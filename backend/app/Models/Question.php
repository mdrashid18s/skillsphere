<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Storage;

class Question extends Model
{
    use HasFactory, SoftDeletes;

    public const DIFFICULTIES = ['easy', 'medium', 'hard'];

    protected $fillable = [
        'category_id', 'class_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'subtopic_id',
        'difficulty', 'text', 'text_hi', 'image_path', 'explanation', 'explanation_hi', 'marks', 'status', 'source', 'year', 'created_by',
    ];

    /** Public URL of the question's diagram / photo, if any. */
    public function imageUrl(): ?string
    {
        return $this->image_path ? Storage::disk('public')->url($this->image_path) : null;
    }

    public function reports(): HasMany
    {
        return $this->hasMany(QuestionReport::class);
    }

    /** Never serialise calibration internals by accident. */
    protected $hidden = ['irt_difficulty', 'irt_discrimination'];

    public function options(): HasMany
    {
        return $this->hasMany(QuestionOption::class)->orderBy('label');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    public function topic(): BelongsTo
    {
        return $this->belongsTo(Topic::class);
    }

    public function subtopic(): BelongsTo
    {
        return $this->belongsTo(Subtopic::class);
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function entranceExam(): BelongsTo
    {
        return $this->belongsTo(EntranceExam::class);
    }

    public function correctLabel(): ?string
    {
        return $this->options->firstWhere('is_correct', true)?->label;
    }
}
