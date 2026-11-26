<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Test extends Model
{
    public const MODE_TOPIC = 'topic';

    public const MODE_MOCK = 'mock';

    public const MODE_PYQ = 'pyq';

    public const MODES = [self::MODE_TOPIC, self::MODE_MOCK, self::MODE_PYQ];

    protected $fillable = [
        'category_id', 'class_id', 'board_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'subtopic_id',
        'mode', 'pyq_year', 'title', 'total_questions', 'duration_minutes', 'marks_per_question', 'negative_marks',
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
