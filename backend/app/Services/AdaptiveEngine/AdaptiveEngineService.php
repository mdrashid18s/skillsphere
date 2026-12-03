<?php

namespace App\Services\AdaptiveEngine;

use App\Models\DifficultySetting;
use App\Models\StudentAnswer;
use App\Models\Test;
use App\Models\User;
use App\Services\AdaptiveEngine\Contracts\DifficultyStrategy;
use App\Services\AdaptiveEngine\Strategies\ThresholdStrategy;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Entry point of the adaptive engine.
 *  - mixFor():      difficulty mix for a new paper (scope mix + personal adjustment)
 *  - recalculate(): refresh scope statistics and apply the strategy (run from a queued job)
 */
class AdaptiveEngineService
{
    public function __construct(private readonly AdaptiveConfig $config) {}

    public function strategy(?string $name = null): DifficultyStrategy
    {
        $name ??= $this->config->global()['strategy'];

        return match ($name) {
            'threshold' => new ThresholdStrategy,
            // 'irt_1pl', 'irt_2pl' → implement Contracts\DifficultyStrategy and register here.
            default => throw new InvalidArgumentException("Unknown adaptive strategy [{$name}]"),
        };
    }

    public function scopeSetting(ScopeKey $key): DifficultySetting
    {
        $base = config('testing.adaptive.base_mix');

        return DifficultySetting::query()->firstOrCreate(
            ['scope_key' => $key->toString()],
            $key->columns() + ['easy_ratio' => $base['easy'], 'medium_ratio' => $base['medium'], 'hard_ratio' => $base['hard']],
        );
    }

    /** @return array{easy: float, medium: float, hard: float} */
    public function mixFor(Test $test, User $user): array
    {
        $setting = $this->scopeSetting(ScopeKey::fromTest($test));
        $cfg = $this->config->forScope($setting);
        $mix = $setting->mix();

        // Personal adjustment: a student's own mastery nudges the mix once enough answers exist;
        // until then, use their onboarding self-assessment (weak | average | expert) for this subject.
        $own = $this->personalStats($user, $test->subtopic_id);
        if ($own['answered'] >= $cfg['personal_min_answers']) {
            $rate = $own['correct'] / $own['answered'];
            $step = $cfg['max_step'] * $cfg['personal_weight'] * 2;
            if ($rate > $cfg['increase_threshold']) {
                $mix = MixShifter::shift($mix, 1, $step, $cfg['min_bucket']);
            } elseif ($rate < $cfg['decrease_threshold']) {
                $mix = MixShifter::shift($mix, -1, $step, $cfg['min_bucket']);
            }
        } else {
            $user->loadMissing('profile');
            $subjectLevel = $user->profile?->subject_levels[(string) $test->subject_id] ?? null;
            if ($subjectLevel === 'weak') {
                $mix = MixShifter::shift($mix, -1, max(0.20, $cfg['max_step'] * 2), $cfg['min_bucket']);
                $toEasy = max(0.0, min(0.15, $mix['medium'] - 0.30));
                $mix['medium'] -= $toEasy;
                $mix['easy'] += $toEasy;
            } elseif ($subjectLevel === 'expert') {
                $mix = MixShifter::shift($mix, 1, max(0.20, $cfg['max_step'] * 2), $cfg['min_bucket']);
                $toHard = max(0.0, min(0.15, $mix['medium'] - 0.35));
                $mix['medium'] -= $toHard;
                $mix['hard'] += $toHard;
            }
        }

        return MixShifter::normalise($mix);
    }

    /** Recompute statistics for a scope over the rolling window and apply the strategy. */
    public function recalculate(ScopeKey $key): DifficultySetting
    {
        $setting = $this->scopeSetting($key);
        $cfg = $this->config->forScope($setting);
        $stats = $this->scopeStats($key, (int) $cfg['window_days']);

        $rec = $this->strategy($cfg['strategy'])->recommend($stats, $setting->mix(), $cfg);

        // Only move the mix once per interval, otherwise steps would compound on every submission.
        $tooSoon = $setting->recalculated_at && $setting->recalculated_at->greaterThan(now()->subHours((int) $cfg['min_recalc_interval_hours']));
        if ($tooSoon && $setting->last_recommendation !== Recommendation::INSUFFICIENT) {
            $rec = new Recommendation($rec->decision, $setting->mix());
        }

        $setting->fill([
            'easy_ratio' => $rec->mix['easy'],
            'medium_ratio' => $rec->mix['medium'],
            'hard_ratio' => $rec->mix['hard'],
            'sample_size' => $stats->answered,
            'unique_students' => $stats->uniqueStudents,
            'correct_rate' => $stats->correctRate(),
            'last_recommendation' => $rec->decision,
            'recalculated_at' => now(),
        ])->save();

        return $setting;
    }

    public function scopeStats(ScopeKey $key, int $windowDays): ScopeStatistics
    {
        $base = StudentAnswer::query()
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->whereNotNull('student_answers.selected_label')
            ->whereNotNull('student_answers.is_correct')
            ->where('test_attempts.submitted_at', '>=', now()->subDays($windowDays))
            ->where('tests.subtopic_id', $key->subtopicId)
            ->where($key->classId ? 'tests.class_id' : 'tests.entrance_exam_id', $key->classId ?? $key->examId);

        $totals = (clone $base)->selectRaw('COUNT(*) AS answered, SUM(CASE WHEN student_answers.is_correct THEN 1 ELSE 0 END) AS correct, COUNT(DISTINCT test_attempts.user_id) AS students')->first();

        $byDiff = (clone $base)->groupBy('questions.difficulty')
            ->select('questions.difficulty', DB::raw('COUNT(*) AS answered'), DB::raw('SUM(CASE WHEN student_answers.is_correct THEN 1 ELSE 0 END) AS correct'))
            ->get()->mapWithKeys(fn ($r) => [$r->difficulty => ['answered' => (int) $r->answered, 'correct' => (int) $r->correct]])->all();

        return new ScopeStatistics((int) ($totals->answered ?? 0), (int) ($totals->correct ?? 0), (int) ($totals->students ?? 0), $byDiff);
    }

    /** @return array{answered: int, correct: int} */
    private function personalStats(User $user, int $subtopicId): array
    {
        $row = StudentAnswer::query()
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->where('test_attempts.user_id', $user->id)
            ->where('questions.subtopic_id', $subtopicId)
            ->whereNotNull('student_answers.is_correct')
            ->whereNotNull('student_answers.selected_label')
            ->selectRaw('COUNT(*) AS answered, SUM(CASE WHEN student_answers.is_correct THEN 1 ELSE 0 END) AS correct')
            ->first();

        return ['answered' => (int) ($row->answered ?? 0), 'correct' => (int) ($row->correct ?? 0)];
    }
}
