<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A student flags a question as wrong or unclear; the super admin resolves or dismisses it. */
class QuestionReport extends Model
{
    public const REASONS = ['wrong_answer', 'typo', 'unclear', 'other'];

    protected $fillable = ['question_id', 'user_id', 'attempt_id', 'reason', 'message', 'status', 'resolved_by', 'resolved_at'];

    protected function casts(): array
    {
        return ['resolved_at' => 'datetime'];
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        $q = $this->question;

        return [
            'id' => (string) $this->id,
            'questionId' => (string) $this->question_id,
            'questionText' => $q?->text,
            'scope' => $q ? ($q->schoolClass?->name ?? $q->entranceExam?->short_name) : null,
            'subject' => $q?->subject?->name,
            'studentName' => $this->user?->name,
            'reason' => $this->reason,
            'message' => $this->message,
            'status' => $this->status,
            'createdAt' => $this->created_at->toIso8601String(),
            'resolvedAt' => $this->resolved_at?->toIso8601String(),
        ];
    }
}
