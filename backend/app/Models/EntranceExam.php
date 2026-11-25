<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EntranceExam extends Model
{
    protected $fillable = ['category_id', 'slug', 'name', 'short_name', 'conducted_by', 'description', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /** Subjects owned by this class/exam (each has its own topics and subtopics). */
    public function subjects(): HasMany
    {
        return $this->hasMany(Subject::class, 'entrance_exam_id')->orderBy('display_order')->orderBy('id');
    }
}
