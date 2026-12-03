<?php

namespace App\Services\Testing;

use App\Models\ActivityLog;
use App\Models\TestAttempt;
use App\Models\TestAttemptEvent;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * The test log: one row per thing that happened in a test, from start to submit.
 * The server writes the events it decides (start, counted warnings, submit); the browser sends what
 * the student did (clicks, question moves, tab switches, full screen, offline).
 */
class TestLogService
{
    /** A test can't log more than this (stops a looping or abusive browser filling the table). */
    public const MAX_EVENTS_PER_ATTEMPT = 5000;

    /** Browser events still accepted this long after the test ended (the last batch, an offline device). */
    public const LATE_MINUTES = 20;

    /**
     * Write one server event.
     *
     * @param  array<string, mixed>  $data
     */
    public function record(TestAttempt $attempt, string $type, array $data = [], ?int $questionNo = null): void
    {
        $request = app()->bound('request') ? request() : null;
        $ua = $request?->userAgent();

        TestAttemptEvent::query()->insert([
            'test_attempt_id' => $attempt->id,
            'user_id' => $attempt->user_id,
            'type' => $type,
            'source' => TestAttemptEvent::SOURCE_SERVER,
            'question_no' => $questionNo,
            'data' => $data ? json_encode($data, JSON_UNESCAPED_UNICODE) : null,
            'duration_ms' => null,
            // Queued auto-submits have no browser behind them.
            'ip_address' => app()->runningInConsole() ? null : $request?->ip(),
            'device_type' => $ua && ! app()->runningInConsole() ? ActivityLog::deviceFrom($ua) : null,
            'occurred_at' => now()->format('Y-m-d H:i:s.v'),
            'created_at' => now(),
        ]);
    }

    /**
     * Store a batch from the browser. Ignored when the test ended long ago or the log is full.
     *
     * @param  list<array{type: string, q?: int|null, data?: array<string, mixed>|null, durationMs?: int|null, at?: string|null}>  $events
     * @return int how many were stored
     */
    public function storeClientEvents(TestAttempt $attempt, array $events, Request $request): int
    {
        if (! $attempt->isInProgress() && $attempt->submitted_at?->lt(now()->subMinutes(self::LATE_MINUTES))) {
            return 0;
        }
        $room = self::MAX_EVENTS_PER_ATTEMPT - TestAttemptEvent::query()->where('test_attempt_id', $attempt->id)->count();
        if ($room <= 0) {
            return 0;
        }

        $now = now();
        $ua = (string) $request->userAgent();
        $device = ActivityLog::deviceFrom($ua);
        $questions = (int) $attempt->answers()->count();

        $rows = collect($events)->take($room)->map(function (array $e) use ($attempt, $request, $device, $now, $questions) {
            $at = isset($e['at']) ? Carbon::parse($e['at']) : $now;
            // Never trust a browser clock far from ours, or a time before the test began.
            if ($at->diffInMinutes($now, true) > 60 || $at->lt($attempt->started_at->copy()->subMinute())) {
                $at = $now;
            }
            $q = isset($e['q']) ? (int) $e['q'] : null;
            $data = isset($e['data']) ? json_encode(array_slice($e['data'], 0, 12), JSON_UNESCAPED_UNICODE) : null;

            return [
                'test_attempt_id' => $attempt->id,
                'user_id' => $attempt->user_id,
                'type' => $e['type'],
                'source' => TestAttemptEvent::SOURCE_CLIENT,
                'question_no' => $q !== null && $q >= 1 && $q <= max(1, $questions) ? $q : null,
                'data' => $data !== false && $data !== null && strlen($data) <= 2000 ? $data : null,
                'duration_ms' => isset($e['durationMs']) ? (int) $e['durationMs'] : null,
                'ip_address' => $request->ip(),
                'device_type' => $device,
                'occurred_at' => $at->copy()->utc()->format('Y-m-d H:i:s.v'),
                'created_at' => $now,
            ];
        })->all();

        TestAttemptEvent::query()->insert($rows);

        return count($rows);
    }
}
