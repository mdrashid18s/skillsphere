<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Points awarded for one submitted test (one row per attempt, so a test never counts twice). */
class PointTransaction extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'test_attempt_id', 'percentage', 'points_awarded', 'source', 'created_at'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['percentage' => 'integer', 'points_awarded' => 'integer', 'created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(TestAttempt::class, 'test_attempt_id');
    }
}
