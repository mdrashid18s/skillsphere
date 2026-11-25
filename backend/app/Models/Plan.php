<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A test package for one entrance exam (category "entrance") or one class (category "class"):
 * "₹price for test_count tests + features (notes, …)". duration_days is optional validity;
 * null means the package lasts until its tests are used. test_count null = unlimited tests.
 */
class Plan extends Model
{
    public const CLASS_WISE = 'class';

    public const ENTRANCE = 'entrance';

    protected $fillable = ['category', 'class_id', 'entrance_exam_id', 'name', 'description', 'price', 'test_count', 'features', 'duration_days', 'is_active', 'sort_order'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'price' => 'integer', 'test_count' => 'integer', 'features' => 'array', 'duration_days' => 'integer', 'sort_order' => 'integer'];
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function entranceExam(): BelongsTo
    {
        return $this->belongsTo(EntranceExam::class);
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    /**
     * Features as students see them: a "notes" line is shown only once this class / exam has
     * at least one active note, so a package never promises notes that are not there yet.
     *
     * @return list<string>
     */
    public function promisedFeatures(): array
    {
        $features = array_values($this->features ?? []);
        $owners = once(fn () => Note::query()->active()->select('class_id', 'entrance_exam_id')->distinct()->get()
            ->map(fn (Note $n) => $n->class_id ? 'c'.$n->class_id : 'e'.$n->entrance_exam_id)->flip()->all());
        $key = $this->class_id ? 'c'.$this->class_id : 'e'.$this->entrance_exam_id;

        return isset($owners[$key]) ? $features : array_values(array_filter($features, fn ($f) => ! preg_match('/\bnotes?\b/i', $f)));
    }

    /**
     * @param  bool  $forStudents  true: features as promised to students (see promisedFeatures); false: as saved (admin form)
     * @return array<string, mixed>
     */
    public function toApi(bool $forStudents = true): array
    {
        $this->loadMissing('schoolClass', 'entranceExam');

        return [
            'id' => (string) $this->id,
            'category' => $this->category,
            'classId' => $this->class_id ? (string) $this->class_id : null,
            'classLevel' => $this->schoolClass?->level,
            'examId' => $this->entrance_exam_id ? (string) $this->entrance_exam_id : null,
            'scopeName' => $this->schoolClass?->name ?? $this->entranceExam?->name,
            'name' => $this->name,
            'description' => $this->description,
            'price' => $this->price,
            'testCount' => $this->test_count,
            'features' => $forStudents ? $this->promisedFeatures() : array_values($this->features ?? []),
            'durationDays' => $this->duration_days,
            'isActive' => $this->is_active,
        ];
    }
}
