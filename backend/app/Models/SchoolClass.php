<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** "Class" is a reserved word in PHP, hence SchoolClass → table `classes`. */
class SchoolClass extends Model
{
    protected $table = 'classes';

    protected $fillable = ['category_id', 'level', 'name', 'slug', 'is_active'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /** Subjects owned by this class/exam (each has its own topics and subtopics). */
    public function subjects(): HasMany
    {
        return $this->hasMany(Subject::class, 'class_id')->orderBy('display_order')->orderBy('id');
    }
}
