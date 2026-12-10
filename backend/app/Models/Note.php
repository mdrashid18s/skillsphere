<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Study notes for one class or one entrance exam (optionally one subject / topic of it).
 * A note has text (body), a PDF (file_path) or both. Free notes are open to every student;
 * the rest unlock with the package for that class or exam.
 */
class Note extends Model
{
    protected $fillable = ['class_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'title', 'body', 'file_path', 'file_name', 'file_size', 'is_free', 'is_active', 'display_order', 'created_by'];

    /** Plans promise notes only where active notes exist (Plan::promisedFeatures): read that again after a change. */
    protected static function booted(): void
    {
        static::saved(fn () => Plan::forgetCoursesWithNotes());
        static::deleted(fn () => Plan::forgetCoursesWithNotes());
    }

    protected function casts(): array
    {
        return ['is_free' => 'boolean', 'is_active' => 'boolean', 'file_size' => 'integer', 'display_order' => 'integer'];
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function entranceExam(): BelongsTo
    {
        return $this->belongsTo(EntranceExam::class);
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    public function topic(): BelongsTo
    {
        return $this->belongsTo(Topic::class);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function category(): string
    {
        return $this->class_id ? Plan::CLASS_WISE : Plan::ENTRANCE;
    }

    public function ownerName(): ?string
    {
        return $this->schoolClass?->name ?? $this->entranceExam?->short_name;
    }

    /** Free notes, staff, or a student with an approved, unexpired package for this class / exam. */
    public function isUnlockedFor(User $user): bool
    {
        if ($this->is_free || $user->isStaff()) {
            return true;
        }

        return Subscription::query()->where('user_id', $user->id)->current()
            ->when($this->class_id, fn ($q) => $q->where('class_id', $this->class_id), fn ($q) => $q->where('entrance_exam_id', $this->entrance_exam_id))
            ->exists();
    }

    /** @return array<string, mixed> */
    public function toApi(bool $unlocked, bool $withBody = false): array
    {
        return array_filter([
            'id' => (string) $this->id,
            'title' => $this->title,
            'category' => $this->category(),
            'classId' => $this->class_id ? (string) $this->class_id : null,
            'examId' => $this->entrance_exam_id ? (string) $this->entrance_exam_id : null,
            'ownerName' => $this->ownerName(),
            'subjectId' => $this->subject_id ? (string) $this->subject_id : null,
            'subjectName' => $this->subject?->name,
            'topicId' => $this->topic_id ? (string) $this->topic_id : null,
            'topicName' => $this->topic?->name,
            'excerpt' => $this->body ? mb_strimwidth(trim(strip_tags($this->body)), 0, 160, '…') : null,
            'body' => $withBody && $unlocked ? $this->body : null,
            'hasFile' => $this->file_path !== null,
            'fileName' => $this->file_name,
            'fileSize' => $this->file_size,
            'isFree' => $this->is_free,
            'isActive' => $this->is_active,
            'displayOrder' => $this->display_order,
            'locked' => ! $unlocked,
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ], fn ($v) => $v !== null);
    }
}
