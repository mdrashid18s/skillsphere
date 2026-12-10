<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Models\Test;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Practice levels: a subject's practice test is taken at easy, medium or hard. Medium opens for a
 * subject after more than config('ranking.unlock_percent') in its easy practice test; hard after
 * more than that in its medium one. Easy is always open.
 */
class PracticeLevelService
{
    /** The level below (medium → easy, hard → medium); null for easy. */
    public static function previous(string $level): ?string
    {
        $i = array_search($level, Test::LEVELS, true);

        return $i ? Test::LEVELS[$i - 1] : null;
    }

    public static function unlockPercent(): float
    {
        return (float) config('ranking.unlock_percent', 75);
    }

    /**
     * A student's best practice score per subject and level, from submitted tests only.
     *
     * @param  list<int>  $subjectIds
     * @return array<int, array<string, array{best: float, tests: int}>> [subject id][level]
     */
    public function bestFor(int $userId, array $subjectIds): array
    {
        if ($subjectIds === []) {
            return [];
        }
        $rows = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_results.user_id', $userId)
            ->where('tests.mode', Test::MODE_PRACTICE)
            ->whereIn('tests.level', Test::LEVELS)
            ->whereIn('tests.subject_id', $subjectIds)
            ->groupBy('tests.subject_id', 'tests.level')
            // A negative total (negative marking) counts as 0%.
            ->selectRaw('tests.subject_id, tests.level, COUNT(*) AS tests, MAX(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS best')
            ->get();

        $out = [];
        foreach ($rows as $r) {
            $out[(int) $r->subject_id][$r->level] = ['best' => round((float) $r->best, 2), 'tests' => (int) $r->tests];
        }

        return $out;
    }

    /**
     * Whether a level is open, given the student's bests for that subject.
     *
     * @param  array<string, array{best: float, tests: int}>  $bests
     */
    public function isOpen(array $bests, string $level): bool
    {
        $below = self::previous($level);

        return $below === null || ($bests[$below]['best'] ?? 0) > self::unlockPercent();
    }

    /** Refuse a practice test at a level the student hasn't opened yet. */
    public function assertOpen(User $user, int $subjectId, string $level): void
    {
        if ($this->isOpen($this->bestFor($user->id, [$subjectId])[$subjectId] ?? [], $level)) {
            return;
        }
        $below = self::previous($level);
        $pct = rtrim(rtrim(number_format(self::unlockPercent(), 2), '0'), '.');

        throw new ApiException(403, 'Score more than '.$pct.'% in the '.ucfirst((string) $below).' practice test of this subject to open '.ucfirst($level).'.', 'level_locked');
    }

    /**
     * The level a practice test is taken at, chosen from the student's marks (they never pick it):
     * the highest level open to them that has enough questions; easy when none does.
     *
     * @param  array<string, array{available: bool}>  $levels  the subject's practice levels, from TestGenerationService::modesFor
     */
    public function autoLevel(User $user, int $subjectId, array $levels): string
    {
        $bests = $this->bestFor($user->id, [$subjectId])[$subjectId] ?? [];

        foreach (array_reverse(Test::LEVELS) as $level) {
            if (($levels[$level]['available'] ?? false) && $this->isOpen($bests, $level)) {
                return $level;
            }
        }

        return Test::LEVEL_EASY;
    }

    /**
     * Each level of a subject for the student: open or locked, their best score and tests taken.
     *
     * @return list<array{level: string, open: bool, best: float|null, tests: int}>
     */
    public function levelsFor(User $user, int $subjectId): array
    {
        $bests = $this->bestFor($user->id, [$subjectId])[$subjectId] ?? [];

        return array_map(fn (string $level) => [
            'level' => $level,
            'open' => $this->isOpen($bests, $level),
            'best' => $bests[$level]['best'] ?? null,
            'tests' => $bests[$level]['tests'] ?? 0,
        ], Test::LEVELS);
    }
}
