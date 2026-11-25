<?php

namespace App\Services\Scoring;

use App\Models\PlatformSetting;
use App\Models\SkillScore;
use App\Models\StudentAnswer;
use App\Models\TestResult;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Skill score (0–1000) — a practice indicator, not an academic grade.
 *
 *   test = 1000 × ( w_d·D + w_a·A + w_c·C + w_s·S )
 *     D  difficulty-weighted correctness  Σ correct·w(diff) / Σ w(diff) over all questions
 *     A  accuracy                         correct / attempted
 *     C  consistency                      1 − stdev(last ≤5 accuracies %) / 50, clamped 0..1 (0.6 for a first test)
 *     S  pace                             min(1, target_seconds / avg seconds per attempted question)
 *   overall = first test ? test : round((1 − α)·previous + α·test)
 *
 * Weights are editable by admins (platform_settings: skill_weights).
 */
class SkillScoreService
{
    public const WEIGHTS_KEY = 'skill_weights';

    /** @return array{accuracy: float, difficulty: float, consistency: float, speed: float} */
    public function weights(): array
    {
        return array_merge(config('testing.skill.weights'), (array) PlatformSetting::get(self::WEIGHTS_KEY, []));
    }

    public function updateWeights(array $w, ?int $userId): array
    {
        PlatformSetting::put(self::WEIGHTS_KEY, array_map('floatval', array_intersect_key($w, config('testing.skill.weights'))), $userId);

        return $this->weights();
    }

    /**
     * @param  Collection<int, StudentAnswer>  $answers  with question loaded, is_correct set
     * @return array{difficulty: float, accuracy: float, consistency: float, speed: float, testSkill: int}
     */
    public function components(Collection $answers, int $timeTakenSeconds, array $previousAccuracies): array
    {
        $dw = config('testing.skill.difficulty_weight');
        $wSum = 0.0;
        $wCorrect = 0.0;
        $attempted = 0;
        $correct = 0;
        foreach ($answers as $a) {
            $w = $dw[$a->question->difficulty] ?? 1.0;
            $wSum += $w;
            if ($a->selected_label !== null) {
                $attempted++;
                if ($a->is_correct) {
                    $correct++;
                    $wCorrect += $w;
                }
            }
        }

        $difficulty = $wSum > 0 ? $wCorrect / $wSum : 0.0;
        $accuracy = $attempted > 0 ? $correct / $attempted : 0.0;
        $speed = $attempted > 0 ? min(1.0, config('testing.skill.target_seconds_per_question') / max(1, $timeTakenSeconds / $attempted)) : 0.0;

        $accs = array_merge(array_slice($previousAccuracies, -4), [$accuracy * 100]);
        $consistency = count($accs) < 2 ? 0.6 : max(0.0, min(1.0, 1 - $this->stdev($accs) / 50));

        $w = $this->weights();
        $testSkill = (int) round(1000 * ($w['difficulty'] * $difficulty + $w['accuracy'] * $accuracy + $w['consistency'] * $consistency + $w['speed'] * $speed));

        return compact('difficulty', 'accuracy', 'consistency', 'speed') + ['testSkill' => max(0, min(1000, $testSkill))];
    }

    /** @return array{overall: int, delta: int|null} */
    public function applyToOverall(User $user, int $testSkill): array
    {
        $row = SkillScore::query()->firstOrNew(['user_id' => $user->id, 'level' => SkillScore::OVERALL, 'subject_id' => null, 'subtopic_id' => null]);
        $previous = $row->exists ? $row->score : null;
        $alpha = config('testing.skill.ema_alpha');
        $overall = $previous === null ? $testSkill : (int) round($previous * (1 - $alpha) + $testSkill * $alpha);
        $row->fill(['score' => $overall])->save();

        return ['overall' => $overall, 'delta' => $previous === null ? null : $overall - $previous];
    }

    /** Update subtopic mastery (Bayesian-smoothed, difficulty-weighted) and subject scores. */
    public function updateMastery(User $user, Collection $answers, int $subjectId, int $testSkill): void
    {
        $dw = config('testing.skill.difficulty_weight');
        $k = config('testing.skill.mastery_prior_weight');

        foreach ($answers->whereNotNull('selected_label')->groupBy(fn ($a) => $a->question->subtopic_id) as $subtopicId => $group) {
            $row = SkillScore::query()->firstOrNew(['user_id' => $user->id, 'level' => SkillScore::SUBTOPIC, 'subject_id' => null, 'subtopic_id' => $subtopicId]);
            $wa = $row->weighted_attempted ?? 0;
            $wc = $row->weighted_correct ?? 0;
            foreach ($group as $a) {
                $w = $dw[$a->question->difficulty] ?? 1.0;
                $wa += $w;
                $wc += $a->is_correct ? $w : 0;
            }
            $row->fill([
                'weighted_attempted' => $wa,
                'weighted_correct' => $wc,
                'questions_attempted' => ($row->questions_attempted ?? 0) + $group->count(),
                'score' => (int) round((($wc + 0.5 * $k) / ($wa + $k)) * 100),
            ])->save();
        }

        $subject = SkillScore::query()->firstOrNew(['user_id' => $user->id, 'level' => SkillScore::SUBJECT, 'subject_id' => $subjectId, 'subtopic_id' => null]);
        $alpha = config('testing.skill.ema_alpha');
        $subject->fill(['score' => $subject->exists ? (int) round($subject->score * (1 - $alpha) + $testSkill * $alpha) : $testSkill])->save();
    }

    /** @return float[] */
    public function previousAccuracies(User $user, int $excludeAttemptId): array
    {
        return TestResult::query()->where('user_id', $user->id)->where('test_attempt_id', '!=', $excludeAttemptId)
            ->latest('id')->limit(4)->pluck('accuracy')->reverse()->map(fn ($v) => (float) $v)->values()->all();
    }

    public static function level(float $pct): string
    {
        return match (true) {
            $pct < 35 => 'beginner',
            $pct < 55 => 'developing',
            $pct < 70 => 'proficient',
            $pct < 85 => 'advanced',
            default => 'expert',
        };
    }

    private function stdev(array $xs): float
    {
        $n = count($xs);
        if ($n < 2) {
            return 0.0;
        }
        $m = array_sum($xs) / $n;

        return sqrt(array_sum(array_map(fn ($x) => ($x - $m) ** 2, $xs)) / $n);
    }
}
