<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Profile extends Model
{
    protected $fillable = ['user_id', 'avatar_url', 'current_class', 'board', 'target_exam', 'city', 'date_of_birth', 'notify_results', 'notify_weekly', 'last_digest_at', 'parent_name', 'parent_email', 'parent_weekly_report', 'parent_report_token'];

    protected function casts(): array
    {
        return ['date_of_birth' => 'date', 'notify_results' => 'boolean', 'notify_weekly' => 'boolean', 'last_digest_at' => 'datetime', 'parent_weekly_report' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
