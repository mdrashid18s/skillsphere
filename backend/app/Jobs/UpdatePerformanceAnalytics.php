<?php

namespace App\Jobs;

use App\Models\PerformanceAnalytic;
use App\Models\TestAttempt;
use App\Support\LocalTime;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;

/** Increments the daily platform + subject aggregates used by the admin analytics page. */
class UpdatePerformanceAnalytics implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly int $attemptId) {}

    public function handle(): void
    {
        $attempt = TestAttempt::query()->with(['result', 'test'])->find($this->attemptId);
        if (! $attempt?->result) {
            return;
        }
        $r = $attempt->result;
        $date = LocalTime::date($attempt->submitted_at);

        DB::transaction(function () use ($r, $date, $attempt) {
            foreach ([['platform', null], ['subject', $attempt->test->subject_id]] as [$dimension, $id]) {
                // whereDate, not firstOrCreate(['date' => 'Y-m-d']): the date cast stores 'Y-m-d 00:00:00' on SQLite,
                // so a plain string match misses the existing row and the second submission of the day hit the unique index.
                $row = PerformanceAnalytic::query()->lockForUpdate()
                    ->whereDate('date', $date)->where('dimension', $dimension)->where('dimension_id', $id)
                    ->first()
                    ?? PerformanceAnalytic::query()->create(['date' => $date, 'dimension' => $dimension, 'dimension_id' => $id]);
                $answered = $row->questions_answered + $r->correct + $r->incorrect;
                $correct = $row->questions_correct + $r->correct;
                $row->update([
                    'attempts' => $row->attempts + 1,
                    'questions_answered' => $answered,
                    'questions_correct' => $correct,
                    'avg_accuracy' => $answered ? round($correct / $answered * 100, 2) : null,
                ]);
            }
        });
    }
}
