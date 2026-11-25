<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentAnswer extends Model
{
    protected $fillable = [
        'test_attempt_id', 'question_id', 'position', 'option_order', 'selected_label',
        'marked_for_review', 'visited', 'time_spent', 'is_correct', 'answered_at',
    ];

    protected $hidden = ['is_correct'];

    protected function casts(): array
    {
        return [
            'option_order' => 'array',
            'marked_for_review' => 'boolean',
            'visited' => 'boolean',
            'is_correct' => 'boolean',
            'answered_at' => 'datetime',
        ];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(TestAttempt::class, 'test_attempt_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class)->withTrashed();
    }

    /** Displayed key (A–D in shuffled order) → stored canonical label. */
    public function storedLabelFor(?string $displayKey): ?string
    {
        if ($displayKey === null) {
            return null;
        }
        $index = array_search($displayKey, ['A', 'B', 'C', 'D'], true);

        return $index === false ? null : ($this->option_order[$index] ?? null);
    }

    /** Stored canonical label → displayed key. */
    public function displayKeyFor(?string $storedLabel): ?string
    {
        if ($storedLabel === null) {
            return null;
        }
        $index = array_search($storedLabel, $this->option_order, true);

        return $index === false ? null : ['A', 'B', 'C', 'D'][$index];
    }
}
