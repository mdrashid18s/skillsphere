<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A subject belongs to exactly one class OR one entrance exam (class_id / entrance_exam_id),
 * and owns its topics → subtopics. "Class 11 · Physics" and "NEET · Physics" are separate rows.
 */
class Subject extends Model
{
    protected $fillable = ['class_id', 'entrance_exam_id', 'slug', 'name', 'icon', 'description', 'is_active', 'display_order'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'display_order' => 'integer'];
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function entranceExam(): BelongsTo
    {
        return $this->belongsTo(EntranceExam::class);
    }

    public function topics(): HasMany
    {
        return $this->hasMany(Topic::class)->orderBy('sort_order');
    }

    /** "Class 11" or "NEET". */
    public function ownerName(): ?string
    {
        return $this->schoolClass?->name ?? $this->entranceExam?->short_name;
    }
}
