<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PerformanceAnalytic extends Model
{
    protected $table = 'performance_analytics';

    protected $fillable = ['date', 'dimension', 'dimension_id', 'attempts', 'questions_answered', 'questions_correct', 'unique_students', 'avg_accuracy'];

    protected function casts(): array
    {
        return ['date' => 'date', 'avg_accuracy' => 'float'];
    }
}
