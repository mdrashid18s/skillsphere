<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One reviewer action: published, not published (with the reason), corrected or deleted a question. */
class QuestionReviewLog extends Model
{
    public const ACTION_PUBLISHED = 'published';

    public const ACTION_REJECTED = 'rejected';

    /** The reviewer corrected the question (only while it was not used in a test). */
    public const ACTION_EDITED = 'edited';

    /** The reviewer deleted the question (only while it was not used in a test). */
    public const ACTION_DELETED = 'deleted';

    public const UPDATED_AT = null;

    /** changes: see App\Support\QuestionChanges (edited: changed fields; deleted: the question as it was). */
    protected $fillable = ['question_id', 'reviewer_id', 'action', 'reason', 'changes'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime', 'changes' => 'array'];
    }

    /** @return BelongsTo<Question, $this> */
    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class)->withTrashed();
    }

    /** @return BelongsTo<User, $this> */
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewer_id');
    }
}
