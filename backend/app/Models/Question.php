<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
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

    public const SOURCE_PYQ = 'pyq';

    public const SOURCES = ['practice', 'ncert', 'mock', 'pyq'];

    /** Option letters, in order. A question has 2 to 6 options: always the first ones (A, B, C…), never gaps. */
    public const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

    public const MIN_OPTIONS = 2;

    public const MAX_OPTIONS = 6;

    /**
     * The first $count letters: what a student sees as A, B, C… for a question with $count options.
     *
     * @return list<string>
     */
    public static function labelsFor(int $count): array
    {
        return array_slice(self::OPTION_LABELS, 0, max(0, min($count, self::MAX_OPTIONS)));
    }

    /** Being written; not sent for review yet. */
    public const STATUS_DRAFT = 'draft';

    /** Waiting for a reviewer. */
    public const STATUS_REVIEW = 'review';

    /** A reviewer did not publish it (review_note says why); it goes back to review once fixed. */
    public const STATUS_REJECTED = 'rejected';

    /** Published by a reviewer: students get it in tests. */
    public const STATUS_ACTIVE = 'active';

    /** Taken out of tests (shown as Inactive). */
    public const STATUS_RETIRED = 'retired';

    protected $fillable = [
        'category_id', 'class_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'subtopic_id', 'question_type_id',
        'difficulty', 'text', 'text_html', 'text_hi', 'image_path', 'explanation', 'explanation_html', 'explanation_hi', 'marks', 'status', 'source', 'year', 'created_by',
        'needs_review', 'submitted_at', 'assigned_to', 'reviewed_by', 'reviewed_at', 'review_note',
    ];

    protected function casts(): array
    {
        return ['year' => 'integer', 'needs_review' => 'boolean', 'submitted_at' => 'datetime', 'reviewed_at' => 'datetime'];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    /** The reviewer the question was given to (App\Services\Testing\ReviewAssigner). */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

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

    /** Single correct, or multiple correct (see QuestionType). */
    public function type(): BelongsTo
    {
        return $this->belongsTo(QuestionType::class, 'question_type_id');
    }

    /** The question's type (from the per-request lookup; single correct when unknown). */
    public function questionType(): QuestionType
    {
        return QuestionType::findById((int) $this->question_type_id) ?? QuestionType::single();
    }

    public function isMultipleCorrect(): bool
    {
        return $this->questionType()->isMultiple();
    }

    /** The first correct option (single correct questions). */
    public function correctLabel(): ?string
    {
        return $this->options->firstWhere('is_correct', true)?->label;
    }

    /**
     * This question's option letters, in order ("A", "B", "C" for three options).
     *
     * @return list<string>
     */
    public function optionLabels(): array
    {
        return $this->options->pluck('label')->sort()->values()->all();
    }

    /** Every correct option, in order: "B" or "AC". */
    public function correctLabels(): ?string
    {
        $labels = $this->options->where('is_correct', true)->pluck('label')->sort()->implode('');

        return $labels === '' ? null : $labels;
    }

    /** The fixed test papers (admin tests, mock papers) this question is in. */
    public function testQuestions(): HasMany
    {
        return $this->hasMany(TestQuestion::class);
    }

    /** Every time it was given to a student in a test. */
    public function studentAnswers(): HasMany
    {
        return $this->hasMany(StudentAnswer::class);
    }

    /**
     * Counts used by usage(): add to a list query so each row needs no extra queries.
     *
     * @param  Builder<Question>  $query
     */
    public function scopeWithUsage(Builder $query): void
    {
        $query->withCount(['testQuestions as used_in_papers_count', 'studentAnswers as used_in_attempts_count']);
    }

    /**
     * Whether the question has been used in a test: in a test paper, or given to a student in any test.
     * A used question is locked for the reviewer: it can't be edited or deleted (results refer to it).
     *
     * @return array{papers: int, attempts: int, locked: bool}
     */
    public function usage(): array
    {
        $papers = (int) ($this->attributes['used_in_papers_count'] ?? $this->testQuestions()->count());
        $attempts = (int) ($this->attributes['used_in_attempts_count'] ?? $this->studentAnswers()->count());

        return ['papers' => $papers, 'attempts' => $attempts, 'locked' => $papers + $attempts > 0];
    }

    public function isUsedInTests(): bool
    {
        return $this->testQuestions()->exists() || $this->studentAnswers()->exists();
    }
}
