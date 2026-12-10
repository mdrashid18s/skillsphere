<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentAnswer extends Model
{
    protected $fillable = [
        'test_attempt_id', 'question_id', 'position', 'option_order', 'selected_label',
        'marked_for_review', 'visited', 'time_spent', 'is_correct', 'score', 'answered_at',
    ];

    protected $hidden = ['is_correct', 'score'];

    protected function casts(): array
    {
        return [
            'option_order' => 'array',
            'marked_for_review' => 'boolean',
            'visited' => 'boolean',
            'is_correct' => 'boolean',
            'score' => 'integer',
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

    /**
     * Displayed keys (A, B, C… in the shuffled order the student saw) → stored labels. One key ("B") or several
     * for a multiple-correct question ("AC"); the result is sorted ("BD"). Null when nothing is chosen, or
     * when a key is not one of this question's options.
     */
    public function storedLabelFor(?string $displayKeys): ?string
    {
        return $this->mapLabels($displayKeys, $this->displayKeys(), $this->option_order);
    }

    /** Stored labels ("B" or "AC") → the keys the student saw, sorted. */
    public function displayKeyFor(?string $storedLabels): ?string
    {
        return $this->mapLabels($storedLabels, $this->option_order, $this->displayKeys());
    }

    /**
     * The keys the student sees, one per option of this question: A, B, C… (2 to 6 options).
     *
     * @return list<string>
     */
    public function displayKeys(): array
    {
        return Question::labelsFor(count($this->option_order ?? []));
    }

    /**
     * @param  list<string>  $from
     * @param  list<string>  $to
     */
    private function mapLabels(?string $labels, array $from, array $to): ?string
    {
        if ($labels === null || $labels === '') {
            return null;
        }
        $out = [];
        foreach (str_split($labels) as $label) {
            $index = array_search($label, $from, true);
            if ($index === false || ! isset($to[$index])) {
                return null;
            }
            $out[] = $to[$index];
        }
        $out = array_unique($out);
        sort($out);

        return implode('', $out);
    }
}
