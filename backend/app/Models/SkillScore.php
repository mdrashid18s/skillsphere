<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SkillScore extends Model
{
    public const OVERALL = 'overall';

    public const SUBJECT = 'subject';

    public const SUBTOPIC = 'subtopic';

    protected $fillable = ['user_id', 'level', 'subject_id', 'subtopic_id', 'score', 'questions_attempted', 'weighted_correct', 'weighted_attempted'];

    protected function casts(): array
    {
        return ['weighted_correct' => 'float', 'weighted_attempted' => 'float'];
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    public function subtopic(): BelongsTo
    {
        return $this->belongsTo(Subtopic::class);
    }
}
