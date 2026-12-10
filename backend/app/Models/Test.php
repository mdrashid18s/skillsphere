<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Test extends Model
{
    public const MODE_TOPIC = 'topic';

    public const MODE_MOCK = 'mock';

    /** Exam-pattern paper: original questions written in the board / exam pattern (questions.source = mock). Not an official past paper. */
    public const MODE_PATTERN = 'pattern';

    /** Practice paper: a fixed, year-style full paper (Set 1–10) built from the question bank. Same paper for every student. */
    public const MODE_PAPER = 'paper';

    /** Practice test: the whole subject (tests.scope holds the internal group ids of its topics). */
    public const MODE_PRACTICE = 'practice';

    /** Previous Year Questions (requires Intermediate or Advance plan). */
    public const MODE_PYQ = 'pyq';

    /** Centralized Admin-created fixed test with curated Question Bank items (<= 10 chars for tests.mode). */
    public const MODE_CENTRALIZED = 'curated';

    /** Every mode a stored test can have (mock, pattern and paper are kept for tests already taken). */
    public const MODES = [self::MODE_TOPIC, self::MODE_PRACTICE, self::MODE_PYQ, self::MODE_MOCK, self::MODE_PATTERN, self::MODE_PAPER, self::MODE_CENTRALIZED];

    /** The test types a student can start: topic test, practice test, or PYQ test. */
    public const STARTABLE = [self::MODE_TOPIC, self::MODE_PRACTICE, self::MODE_PYQ];

    /** Admin-managed publication statuses. */
    public const STATUS_DRAFT = 'draft';

    public const STATUS_PUBLISHED = 'published';

    public const STATUS_UNPUBLISHED = 'unpublished';

    public const STATUSES = [self::STATUS_DRAFT, self::STATUS_PUBLISHED, self::STATUS_UNPUBLISHED];

    /** Access modes for centralized tests. */
    public const ACCESS_FREE = 'free';

    public const ACCESS_PAID = 'paid';

    public const ACCESS_TYPES = [self::ACCESS_FREE, self::ACCESS_PAID];

    /** Levels of a practice test (only questions of that difficulty); see config/ranking.php. */
    public const LEVEL_EASY = 'easy';

    public const LEVEL_MEDIUM = 'medium';

    public const LEVEL_HARD = 'hard';

    public const LEVELS = [self::LEVEL_EASY, self::LEVEL_MEDIUM, self::LEVEL_HARD];

    protected $fillable = [
        'is_admin_managed', 'category_id', 'class_id', 'board_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'subtopic_id',
        'mode', 'level', 'pyq_year', 'paper_set', 'scope', 'scope_key', 'subject_ids', 'topic_ids',
        'title', 'description', 'status', 'access_type', 'max_attempts',
        'total_questions', 'duration_minutes', 'marks_per_question', 'negative_marks',
        'available_from', 'available_until', 'published_at', 'created_by',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'is_admin_managed' => 'boolean',
            'scope' => 'array',
            'subject_ids' => 'array',
            'topic_ids' => 'array',
            'pyq_year' => 'integer',
            'max_attempts' => 'integer',
            'available_from' => 'datetime',
            'available_until' => 'datetime',
            'published_at' => 'datetime',
        ];
    }

    public function scopeAdminManaged(Builder $query): Builder
    {
        return $query->where('is_admin_managed', true);
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_PUBLISHED);
    }

    public function isPublished(): bool
    {
        return $this->status === self::STATUS_PUBLISHED;
    }

    public function isFree(): bool
    {
        return ($this->access_type ?? self::ACCESS_FREE) === self::ACCESS_FREE;
    }

    public function isExpiredWindow(): bool
    {
        return $this->available_until !== null && $this->available_until->isPast();
    }

    public function isBeforeWindow(): bool
    {
        return $this->available_from !== null && $this->available_from->isFuture();
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function board(): BelongsTo
    {
        return $this->belongsTo(Board::class);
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

    public function subtopic(): BelongsTo
    {
        return $this->belongsTo(Subtopic::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function testQuestions(): HasMany
    {
        return $this->hasMany(TestQuestion::class)->orderBy('position');
    }

    public function curatedQuestions(): BelongsToMany
    {
        return $this->belongsToMany(Question::class, 'test_questions')
            ->withPivot(['position', 'marks'])
            ->orderByPivot('position');
    }

    public function plans(): BelongsToMany
    {
        return $this->belongsToMany(Plan::class, 'plan_tests')->withTimestamps();
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(TestAttempt::class);
    }
}
