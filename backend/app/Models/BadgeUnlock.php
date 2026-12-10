<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A badge level the student reached, with when it was unlocked and when they saw the celebration. */
class BadgeUnlock extends Model
{
    public $timestamps = false;

    protected $fillable = ['user_id', 'badge_tier', 'badge_level', 'points', 'unlocked_at', 'seen_at'];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['badge_level' => 'integer', 'points' => 'integer', 'unlocked_at' => 'datetime', 'seen_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
