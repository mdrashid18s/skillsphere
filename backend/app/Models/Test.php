<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Test extends Model
{
    public const MODE_TOPIC = 'topic';

    public const MODE_MOCK = 'mock';

    /** Exam-pattern paper: original questions written in the board / exam pattern (questions.source = mock). Not an official past paper. */
    public const MODE_PATTERN = 'pattern';

    /** Practice paper: a fixed, year-style full paper (Set 1–10) built from the question bank. Same paper for every student. */
    public const MODE_PAPER = 'paper';

    /** Practice papers offered per subject. */
    public const PAPER_SETS = 10;

    public const MODES = [self::MODE_TOPIC, self::MODE_MOCK, self::MODE_PATTERN, self::MODE_PAPER];

    protected $fillable = [
        'category_id', 'class_id', 'board_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'subtopic_id',
        'mode', 'paper_set', 'title', 'total_questions', 'duration_minutes', 'marks_per_question', 'negative_marks',
    ];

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

    public function attempts(): HasMany
    {
        return $this->hasMany(TestAttempt::class);
    }
}
