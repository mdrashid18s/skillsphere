<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One step in a test's log (see the test_attempt_events migration). Server events are written by
 * AttemptService; browser events come in batches from POST /attempts/{id}/events.
 */
class TestAttemptEvent extends Model
{
    public const UPDATED_AT = null;

    public const SOURCE_CLIENT = 'client';

    public const SOURCE_SERVER = 'server';

    /** Written by the server only. */
    public const SERVER_TYPES = ['started', 'warning', 'device_switched', 'submitted', 'auto_submitted'];

    /** What the browser may send. */
    public const CLIENT_TYPES = [
        'opened', 'answer_select', 'answer_clear', 'mark', 'unmark', 'navigate', 'palette_open',
        'submit_dialog_open', 'submit_dialog_cancel', 'submit_confirm', 'tab_hidden', 'tab_visible',
        'window_blur', 'window_focus', 'fullscreen_exit', 'fullscreen_enter', 'warning_shown',
        'copy', 'paste', 'right_click', 'offline', 'online', 'time_up', 'left_submit',
        'other_device', 'page_close',
    ];

    /** Events that mean the student left the test screen. */
    public const LEAVE_TYPES = ['tab_hidden', 'fullscreen_exit', 'window_blur'];

    protected $fillable = ['test_attempt_id', 'user_id', 'type', 'source', 'question_no', 'data', 'duration_ms', 'ip_address', 'device_type', 'occurred_at'];

    protected function casts(): array
    {
        return ['data' => 'array', 'question_no' => 'integer', 'duration_ms' => 'integer', 'occurred_at' => 'datetime'];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(TestAttempt::class, 'test_attempt_id');
    }

    /** @return array{id: string, type: string, source: string, questionNo: int|null, data: array<string, mixed>|null, durationMs: int|null, ip: string|null, device: string|null, at: string} */
    public function toApi(): array
    {
        return [
            'id' => (string) $this->id,
            'type' => $this->type,
            'source' => $this->source,
            'questionNo' => $this->question_no,
            'data' => $this->data,
            'durationMs' => $this->duration_ms,
            'ip' => $this->ip_address,
            'device' => $this->device_type,
            'at' => $this->occurred_at->format('Y-m-d\TH:i:s.vP'),
        ];
    }
}
