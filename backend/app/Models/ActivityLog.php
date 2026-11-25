<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One step of a visitor's / student's journey (see the activity_logs migration). */
class ActivityLog extends Model
{
    protected $fillable = [
        'session_id', 'user_type', 'user_id', 'email', 'name', 'phone', 'page_url', 'page_title', 'referrer',
        'event_category', 'event_action', 'event_label', 'event_data', 'step_number', 'status', 'error_message',
        'duration_ms', 'ip_address', 'user_agent', 'device_type',
    ];

    protected function casts(): array
    {
        return ['event_data' => 'array', 'step_number' => 'integer', 'duration_ms' => 'integer'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function deviceFrom(?string $userAgent): string
    {
        $ua = strtolower((string) $userAgent);
        if (preg_match('/ipad|tablet|kindle|silk|(android(?!.*mobile))/', $ua)) {
            return 'tablet';
        }

        return preg_match('/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/', $ua) ? 'mobile' : 'desktop';
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        return [
            'id' => (string) $this->id,
            'sessionId' => $this->session_id,
            'userType' => $this->user_type,
            'userId' => $this->user_id ? (string) $this->user_id : null,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'pageUrl' => $this->page_url,
            'pageTitle' => $this->page_title,
            'referrer' => $this->referrer,
            'category' => $this->event_category,
            'action' => $this->event_action,
            'label' => $this->event_label,
            'data' => $this->event_data,
            'step' => $this->step_number,
            'status' => $this->status,
            'error' => $this->error_message,
            'durationMs' => $this->duration_ms,
            'device' => $this->device_type,
            'ip' => $this->ip_address,
            'at' => $this->created_at?->toIso8601String(),
        ];
    }
}
