<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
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

    private const COURSES_WITH_NOTES = 'plans.courses-with-notes';

    protected $fillable = ['category', 'class_id', 'entrance_exam_id', 'name', 'description', 'price', 'test_count', 'features', 'duration_days', 'includes_pyq', 'is_active', 'sort_order'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'includes_pyq' => 'boolean', 'price' => 'integer', 'test_count' => 'integer', 'features' => 'array', 'duration_days' => 'integer', 'sort_order' => 'integer'];
    }

    /** Basic plans do not include PYQs; Intermediate, Advance and custom plans include PYQs unless disabled. */
    public function includesPyq(): bool
    {
        if ($this->includes_pyq !== null) {
            return (bool) $this->includes_pyq;
        }

        return ! str_ends_with(strtolower((string) $this->name), ' basic');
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

    public function assignedTests(): BelongsToMany
    {
        return $this->belongsToMany(Test::class, 'plan_tests')->withTimestamps();
    }

    /**
     * The classes ("c12") and exams ("e3") that have at least one active note, read once per request or
     * queue job and shared by every plan (a list of 48 plans asked for it 48 times). Scoped: Laravel
     * forgets it after each request and each queue job, and saving or deleting a note forgets it too.
     *
     * @return array<string, int>
     */
    private static function coursesWithNotes(): array
    {
        $app = app();
        if (! $app->bound(self::COURSES_WITH_NOTES)) {
            $app->scoped(self::COURSES_WITH_NOTES, fn () => Note::query()->active()->select('class_id', 'entrance_exam_id')->distinct()->get()
                ->map(fn (Note $n) => $n->class_id ? 'c'.$n->class_id : 'e'.$n->entrance_exam_id)->flip()->all());
        }

        return $app->make(self::COURSES_WITH_NOTES);
    }

    /** A note was added, changed or removed: the next plan list reads the courses with notes again. */
    public static function forgetCoursesWithNotes(): void
    {
        app()->forgetInstance(self::COURSES_WITH_NOTES);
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
        $owners = self::coursesWithNotes();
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
            'includesPyq' => $this->includesPyq(),
            'isActive' => $this->is_active,
        ];
    }
}
