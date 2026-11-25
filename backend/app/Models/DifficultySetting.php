<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DifficultySetting extends Model
{
    protected $fillable = [
        'scope_key', 'category_id', 'class_id', 'entrance_exam_id', 'subject_id', 'topic_id', 'subtopic_id',
        'easy_ratio', 'medium_ratio', 'hard_ratio', 'sample_size', 'unique_students', 'correct_rate',
        'last_recommendation', 'config', 'recalculated_at',
    ];

    protected function casts(): array
    {
        return [
            'easy_ratio' => 'float',
            'medium_ratio' => 'float',
            'hard_ratio' => 'float',
            'correct_rate' => 'float',
            'config' => 'array',
            'recalculated_at' => 'datetime',
        ];
    }

    /** @return array{easy: float, medium: float, hard: float} */
    public function mix(): array
    {
        return ['easy' => $this->easy_ratio, 'medium' => $this->medium_ratio, 'hard' => $this->hard_ratio];
    }
}
