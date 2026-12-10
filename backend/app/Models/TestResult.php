<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TestResult extends Model
{
    protected $fillable = [
        'test_attempt_id', 'user_id', 'score', 'max_score', 'correct', 'incorrect', 'partial', 'unattempted', 'accuracy',
        'time_taken_seconds', 'test_skill_score', 'overall_skill_score', 'skill_score_delta', 'components',
        'topic_performance', 'difficulty_performance', 'progression', 'strengths', 'improvements',
    ];

    protected function casts(): array
    {
        return [
            'accuracy' => 'float',
            'components' => 'array',
            'topic_performance' => 'array',
            'difficulty_performance' => 'array',
            'progression' => 'array',
            'strengths' => 'array',
            'improvements' => 'array',
        ];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(TestAttempt::class, 'test_attempt_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
