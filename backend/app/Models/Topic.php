<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Topic extends Model
{
    protected $fillable = ['subject_id', 'slug', 'name', 'description', 'is_active', 'sort_order'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'sort_order' => 'integer'];
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    public function subtopics(): HasMany
    {
        return $this->hasMany(Subtopic::class)->orderBy('sort_order');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    /**
     * Subtopics are no longer shown anywhere: tests and questions work per topic. Internally each
     * question still sits in a subtopic row (the adaptive engine and old results use it), so a topic
     * keeps one hidden group: its first subtopic, created on demand.
     */
    public function defaultSubtopic(): Subtopic
    {
        return $this->subtopics()->first()
            ?? $this->subtopics()->create(['slug' => 'general', 'name' => $this->name, 'is_active' => true, 'sort_order' => 1]);
    }
}
