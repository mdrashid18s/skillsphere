<?php

namespace App\Services\Scoring;

use App\Models\Question;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\User;
use App\Services\Testing\PracticeLevelService;
use App\Services\Testing\TestGenerationService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Leaderboard of a course (one class or one exam), in badge groups: a student is ranked only against
 * students with the same badge (Bronze 1 with Bronze 1, Silver 2 with Silver 2 …) and sees only their
 * own group. When the course earns no badges, everyone of the course is one group.
 *
 * To be ranked, a student needs a submitted practice test of every required subject of the course
 * (at least at Easy). Their practice level is the highest level (easy → medium → hard) finished in every
 * subject, a level counting only when the one below was above the unlock % in each subject. Only the
 * best attempt per subject counts, so retakes never add marks.
 *
 * Order inside a group: badge points, then overall practice % (marks ÷ maximum over the subjects at the
 * student's level), then marks, then accuracy, then the average % of all tests in the course. The practice
 * level itself does not decide the order.
 * Students equal on all of them share a rank (1, 2, 2, 4 …).
 */
class OverallRankingService
{
    public function __construct(
        private readonly PracticeLevelService $levels,
        private readonly BadgeService $badges,
    ) {}

    /**
     * The subjects a student must finish at each level: the course's active subjects that have enough
     * questions of that difficulty for a practice test.
     *
     * @return array<string, Collection<int, Subject>> [level => subjects]
     */
    public function requiredSubjects(string $category, int $ownerId): array
    {
        $column = $category === 'class' ? 'class_id' : 'entrance_exam_id';
        $subjects = Subject::query()->where('is_active', true)->where($column, $ownerId)
            ->orderBy('display_order')->orderBy('name')->get(['id', 'name', 'icon']);

        $counts = $subjects->isEmpty() ? collect() : Question::query()->where('status', 'active')->where('source', '!=', Question::SOURCE_PYQ)
            ->whereIn('subject_id', $subjects->modelKeys())->whereIn('difficulty', Test::LEVELS)
            ->groupBy('subject_id', 'difficulty')->selectRaw('subject_id, difficulty, COUNT(*) AS n')->get()
            ->mapWithKeys(fn ($r) => [$r->subject_id.':'.$r->difficulty => (int) $r->n]);
        $min = TestGenerationService::minPaperQuestions();

        $out = [];
        foreach (Test::LEVELS as $level) {
            $out[$level] = $subjects->filter(fn (Subject $s) => ($counts[$s->id.':'.$level] ?? 0) >= $min)->values();
        }

        return $out;
    }

    /**
     * The viewer's badge group: its ranking and the viewer's own standing (their rank, or what is
     * left to do when they are not ranked yet). When `$levelFilter` (easy|medium|hard) is provided,
     * returns a dedicated leaderboard comparing ONLY students who completed that difficulty level.
     *
     * @return array<string, mixed>
     */
    public function board(string $category, int $ownerId, User $viewer, ?string $levelFilter = null): array
    {
        $required = $this->requiredSubjects($category, $ownerId);
        $standings = $levelFilter
            ? $this->standingsForLevel($category, $ownerId, $required, $levelFilter)
            : $this->standings($category, $ownerId, $required);
        $withBadges = $this->badges->showsOnLeaderboard($category, $ownerId);

        // The viewer's group: their badge (or the whole course without badges).
        $points = (int) User::query()->whereKey($viewer->id)->value('total_points');
        $group = $withBadges ? $this->badges->brief($points) + ['key' => $this->groupKey($points)] : null;
        $groupKey = $group['key'] ?? 'all';

        $inGroup = array_values(array_filter($standings, fn (array $s) => $s['group'] === $groupKey));
        $inGroup = $this->rank($inGroup);
        $limit = max(1, (int) config('ranking.max_rows', 200));
        $mine = collect($inGroup)->firstWhere('userId', $viewer->id);
        $subjectsForHeader = $levelFilter ? $required[$levelFilter] : $required[Test::LEVEL_EASY];

        return [
            'badges' => $withBadges,
            'level' => $levelFilter,
            'group' => $group ? ['label' => $group['label'], 'tier' => $group['tier'], 'image' => $group['image'], 'color' => $group['color']] : null,
            'unlockPercent' => PracticeLevelService::unlockPercent(),
            'subjects' => $subjectsForHeader->map(fn (Subject $s) => ['id' => (string) $s->id, 'name' => $s->name, 'icon' => $s->icon])->all(),
            'rows' => array_map(fn (array $s) => $this->publicRow($s, $viewer), array_slice($inGroup, 0, $limit)),
            'totalRanked' => count($inGroup),
            'me' => $levelFilter
                ? $this->viewerStandingForLevel($viewer, $required, $levelFilter, $points, $mine, $withBadges)
                : $this->viewerStanding($viewer, $required, $points, $mine, $withBadges),
        ];
    }

    /** The badge group a points total falls in ("bronze:1"). */
    private function groupKey(int $points, ?array $levels = null): string
    {
        $current = $this->badges->badgeFor($points, $levels)['current'];

        return $current['tier'].':'.$current['level'];
    }

    /**
     * Every ranked student of the course with their numbers and badge group (not yet ranked), cached
     * until a result of the course, a points total or the rules change.
     *
     * @param  array<string, Collection<int, Subject>>  $required
     * @return list<array<string, mixed>>
     */
    public function standings(string $category, int $ownerId, array $required): array
    {
        if ($required[Test::LEVEL_EASY]->isEmpty()) {
            return [];
        }
        $column = $category === 'class' ? 'tests.class_id' : 'tests.entrance_exam_id';
        $withBadges = $this->badges->showsOnLeaderboard($category, $ownerId);

        $stamp = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where($column, $ownerId)
            ->selectRaw('COUNT(*) AS n, MAX(test_results.id) AS last_id, MAX(test_results.updated_at) AS last_at')
            ->first();
        $points = DB::table('users')->where('role', User::ROLE_STUDENT)->selectRaw('SUM(total_points) AS p, MAX(updated_at) AS u')->first();
        // v3: practice level no longer decides the order.
        $key = 'ranking:overall:v3:'.sha1(json_encode([
            $category, $ownerId, array_map(fn ($c) => $c->modelKeys(), $required), PracticeLevelService::unlockPercent(),
            (array) $stamp, (array) $points, $withBadges ? $this->badges->levels() : null,
        ]));

        return Cache::remember($key, now()->addMinutes(max(1, (int) config('ranking.cache_minutes', 30))), fn () => $this->compute($column, $ownerId, $required, $withBadges));
    }

    /**
     * Separate difficulty leaderboard (easy | medium | hard): compares students STRICTLY within `$level`
     * across the course's required active subjects using both practice & curated published tests at that level.
     *
     * @param  array<string, Collection<int, Subject>>  $required
     * @return list<array<string, mixed>>
     */
    public function standingsForLevel(string $category, int $ownerId, array $required, string $level): array
    {
        $levelSubjects = $required[$level] ?? collect();
        if ($levelSubjects->isEmpty()) {
            return [];
        }
        $column = $category === 'class' ? 'tests.class_id' : 'tests.entrance_exam_id';
        $withBadges = $this->badges->showsOnLeaderboard($category, $ownerId);
        $subjectIds = $levelSubjects->modelKeys();

        $results = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->whereIn('test_attempts.status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED])
            ->where('tests.level', $level)
            ->where(function ($q) {
                $q->where('tests.mode', Test::MODE_PRACTICE)
                    ->orWhere(fn ($c) => $c->where('tests.is_admin_managed', true)->where('tests.status', Test::STATUS_PUBLISHED));
            })
            ->whereIn('tests.subject_id', $subjectIds)
            ->where(function ($q) use ($column, $ownerId) {
                $q->where($column, $ownerId)
                    ->orWhere(fn ($g) => $g->where('tests.is_admin_managed', true)->whereNull('tests.class_id')->whereNull('tests.entrance_exam_id'));
            })
            ->where('users.role', User::ROLE_STUDENT)
            ->where('users.status', '!=', 'suspended')
            ->orderBy('test_results.id')
            ->get(['test_results.user_id', 'tests.subject_id', 'test_results.score', 'test_results.max_score', 'test_results.correct', 'test_results.incorrect']);

        $best = [];
        foreach ($results as $r) {
            $max = (float) $r->max_score;
            if ($max <= 0) {
                continue;
            }
            $score = max(0.0, (float) $r->score);
            $row = ['pct' => $score * 100 / $max, 'score' => $score, 'max' => $max, 'correct' => (int) $r->correct, 'incorrect' => (int) $r->incorrect];
            $current = $best[$r->user_id][$r->subject_id] ?? null;
            if ($current === null || $row['pct'] > $current['pct'] || ($row['pct'] == $current['pct'] && $row['score'] > $current['score'])) {
                $best[$r->user_id][$r->subject_id] = $row;
            }
        }

        $ranked = [];
        $reqCount = count($subjectIds);
        foreach ($best as $userId => $bySubject) {
            if (count(array_intersect_key($bySubject, array_flip($subjectIds))) !== $reqCount) {
                continue;
            }
            $atLevel = array_intersect_key($bySubject, array_flip($subjectIds));
            $obtained = array_sum(array_column($atLevel, 'score'));
            $maxMarks = array_sum(array_column($atLevel, 'max'));
            $correct = array_sum(array_column($atLevel, 'correct'));
            $answered = $correct + array_sum(array_column($atLevel, 'incorrect'));
            $ranked[(int) $userId] = [
                'userId' => (int) $userId,
                'level' => $level,
                'levelIndex' => array_search($level, Test::LEVELS, true),
                'percentage' => $maxMarks > 0 ? round($obtained * 100 / $maxMarks, 2) : 0.0,
                'obtained' => round($obtained, 2),
                'maxMarks' => round($maxMarks, 2),
                'accuracy' => $answered > 0 ? round($correct * 100 / $answered, 2) : 0.0,
                'completedSubjects' => count($atLevel),
                'requiredSubjects' => $reqCount,
            ];
        }
        if ($ranked === []) {
            return [];
        }

        $averages = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('tests.level', $level)
            ->whereIn('test_results.user_id', array_keys($ranked))
            ->groupBy('test_results.user_id')
            ->selectRaw('test_results.user_id, COUNT(*) AS tests, AVG(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS avg_pct')
            ->get()->keyBy('user_id');
        $people = DB::table('users')->leftJoin('profiles', 'profiles.user_id', '=', 'users.id')
            ->whereIn('users.id', array_keys($ranked))
            ->get(['users.id', 'users.name', 'users.total_points', 'profiles.avatar_url', 'profiles.city'])->keyBy('id');
        $badgeLevels = $withBadges ? $this->badges->levels() : null;

        foreach ($ranked as $userId => &$row) {
            $person = $people[$userId] ?? null;
            $points = (int) ($person->total_points ?? 0);
            $row['name'] = self::displayName((string) ($person->name ?? 'Student'));
            $row['avatarUrl'] = $person->avatar_url ?? null;
            $row['city'] = $person->city ?? null;
            $row['points'] = $points;
            $row['badge'] = $withBadges ? $this->badges->brief($points, $badgeLevels) : null;
            $row['group'] = $withBadges ? $this->groupKey($points, $badgeLevels) : 'all';
            $row['averagePercentage'] = round((float) ($averages[$userId]->avg_pct ?? 0), 2);
            $row['tests'] = (int) ($averages[$userId]->tests ?? 0);
        }
        unset($row);

        return array_values($ranked);
    }

    /**
     * @param  array<string, Collection<int, Subject>>  $required
     * @return list<array<string, mixed>>
     */
    private function compute(string $column, int $ownerId, array $required, bool $withBadges): array
    {
        $allSubjectIds = collect($required)->flatMap(fn (Collection $c) => $c->modelKeys())->unique()->values()->all();
        $results = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->where('tests.mode', Test::MODE_PRACTICE)->whereIn('tests.level', Test::LEVELS)
            ->whereIn('tests.subject_id', $allSubjectIds)->where($column, $ownerId)
            ->where('users.role', User::ROLE_STUDENT)->where('users.status', '!=', 'suspended')
            ->orderBy('test_results.id')
            ->get(['test_results.user_id', 'tests.subject_id', 'tests.level', 'test_results.score', 'test_results.max_score', 'test_results.correct', 'test_results.incorrect']);

        // The best attempt per student, level and subject: highest %, then more marks, then the earlier one.
        $best = [];
        foreach ($results as $r) {
            $max = (float) $r->max_score;
            if ($max <= 0) {
                continue;
            }
            $score = max(0.0, (float) $r->score);
            $row = ['pct' => $score * 100 / $max, 'score' => $score, 'max' => $max, 'correct' => (int) $r->correct, 'incorrect' => (int) $r->incorrect];
            $current = $best[$r->user_id][$r->level][$r->subject_id] ?? null;
            if ($current === null || $row['pct'] > $current['pct'] || ($row['pct'] == $current['pct'] && $row['score'] > $current['score'])) {
                $best[$r->user_id][$r->level][$r->subject_id] = $row;
            }
        }

        $unlock = PracticeLevelService::unlockPercent();
        $ranked = [];
        foreach ($best as $userId => $byLevel) {
            // The highest level finished in every required subject (with the level below cleared).
            $reached = null;
            foreach (Test::LEVELS as $i => $level) {
                $ids = $required[$level]->modelKeys();
                $done = $ids !== [] && count(array_intersect_key($byLevel[$level] ?? [], array_flip($ids))) === count($ids);
                $below = PracticeLevelService::previous($level);
                $cleared = $below === null || collect($ids)->every(fn ($id) => ($byLevel[$below][$id]['pct'] ?? 0) > $unlock);
                if (! $done || ! $cleared) {
                    break;
                }
                $reached = $level;
            }
            if ($reached === null) {
                continue;
            }

            $atLevel = array_intersect_key($byLevel[$reached], array_flip($required[$reached]->modelKeys()));
            $obtained = array_sum(array_column($atLevel, 'score'));
            $maxMarks = array_sum(array_column($atLevel, 'max'));
            $correct = array_sum(array_column($atLevel, 'correct'));
            $answered = $correct + array_sum(array_column($atLevel, 'incorrect'));
            $ranked[(int) $userId] = [
                'userId' => (int) $userId,
                'level' => $reached,
                'levelIndex' => array_search($reached, Test::LEVELS, true),
                'percentage' => round($obtained * 100 / $maxMarks, 2),
                'obtained' => round($obtained, 2),
                'maxMarks' => round($maxMarks, 2),
                'accuracy' => $answered > 0 ? round($correct * 100 / $answered, 2) : 0.0,
                'completedSubjects' => count($atLevel),
                'requiredSubjects' => $required[$reached]->count(),
            ];
        }
        if ($ranked === []) {
            return [];
        }

        // Average % of every test of the course (the last tie-break).
        $averages = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where($column, $ownerId)->whereIn('test_results.user_id', array_keys($ranked))
            ->groupBy('test_results.user_id')
            ->selectRaw('test_results.user_id, COUNT(*) AS tests, AVG(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS avg_pct')
            ->get()->keyBy('user_id');
        $people = DB::table('users')->leftJoin('profiles', 'profiles.user_id', '=', 'users.id')
            ->whereIn('users.id', array_keys($ranked))
            ->get(['users.id', 'users.name', 'users.total_points', 'profiles.avatar_url', 'profiles.city'])->keyBy('id');
        $badgeLevels = $withBadges ? $this->badges->levels() : null;

        foreach ($ranked as $userId => &$row) {
            $person = $people[$userId] ?? null;
            $points = (int) ($person->total_points ?? 0);
            $row['name'] = self::displayName((string) ($person->name ?? 'Student'));
            $row['avatarUrl'] = $person->avatar_url ?? null;
            $row['city'] = $person->city ?? null;
            $row['points'] = $points;
            $row['badge'] = $withBadges ? $this->badges->brief($points, $badgeLevels) : null;
            $row['group'] = $withBadges ? $this->groupKey($points, $badgeLevels) : 'all';
            $row['averagePercentage'] = round((float) ($averages[$userId]->avg_pct ?? 0), 2);
            $row['tests'] = (int) ($averages[$userId]->tests ?? 0);
        }
        unset($row);

        return array_values($ranked);
    }

    /**
     * Order a group and number it: badge points, then overall %, marks, accuracy, average %. The practice
     * level is not part of it (it is set from the marks on its own and not shown).
     * Students equal on all of them share a rank; the next one skips (1, 2, 2, 4).
     *
     * @param  list<array<string, mixed>>  $rows
     * @return list<array<string, mixed>>
     */
    private function rank(array $rows): array
    {
        $tie = fn (array $r) => [$r['points'], $r['percentage'], $r['obtained'], $r['accuracy'], $r['averagePercentage']];
        usort($rows, fn (array $a, array $b) => [...$tie($b), $a['userId']] <=> [...$tie($a), $b['userId']]);

        $previous = null;
        foreach ($rows as $i => &$row) {
            $row['rank'] = $previous !== null && $previous[0] === $tie($row) ? $previous[1] : $i + 1;
            $previous = [$tie($row), $row['rank']];
        }
        unset($row);

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $s
     * @return array<string, mixed>
     */
    private function publicRow(array $s, User $viewer): array
    {
        return [
            'userId' => (string) $s['userId'],
            'rank' => $s['rank'],
            'name' => $s['name'],
            'avatarUrl' => $s['avatarUrl'],
            'city' => $s['city'],
            'points' => $s['points'],
            'badge' => $s['badge'],
            'level' => $s['level'],
            'percentage' => $s['percentage'],
            'obtained' => $s['obtained'],
            'maxMarks' => $s['maxMarks'],
            'accuracy' => $s['accuracy'],
            'averagePercentage' => $s['averagePercentage'],
            'completedSubjects' => $s['completedSubjects'],
            'requiredSubjects' => $s['requiredSubjects'],
            'isMe' => $s['userId'] === $viewer->id,
        ];
    }

    /**
     * The viewer's rank in their group when ranked; otherwise "Rank not available". Progress is shown
     * for the level they are working on: Easy until ranked, then the next level up.
     *
     * @param  array<string, Collection<int, Subject>>  $required
     * @param  array<string, mixed>|null  $mine
     * @return array<string, mixed>
     */
    private function viewerStanding(User $viewer, array $required, int $points, ?array $mine, bool $withBadges): array
    {
        $current = $mine['level'] ?? null;
        $i = $current === null ? 0 : array_search($current, Test::LEVELS, true) + 1;
        $working = Test::LEVELS[$i] ?? null;
        $subjects = $working ? $required[$working] : collect();

        $bests = $this->levels->bestFor($viewer->id, $required[Test::LEVEL_EASY]->merge($subjects)->modelKeys());
        $progress = $subjects->map(function (Subject $s) use ($bests, $working) {
            $here = $bests[$s->id] ?? [];

            return [
                'subjectId' => (string) $s->id,
                'name' => $s->name,
                'icon' => $s->icon,
                'open' => $this->levels->isOpen($here, $working),
                'completed' => isset($here[$working]),
                'best' => $here[$working]['best'] ?? null,
                'tests' => $here[$working]['tests'] ?? 0,
            ];
        })->values()->all();

        return [
            'ranked' => $mine !== null,
            'rank' => $mine['rank'] ?? null,
            'points' => $points,
            'badge' => $withBadges ? $this->badges->brief($points) : null,
            'level' => $current,
            'percentage' => $mine['percentage'] ?? null,
            'obtained' => $mine['obtained'] ?? null,
            'maxMarks' => $mine['maxMarks'] ?? null,
            'accuracy' => $mine['accuracy'] ?? null,
            'averagePercentage' => $mine['averagePercentage'] ?? null,
            // The level being worked on (null once hard is finished) and its subjects.
            'progressLevel' => $working,
            'completedSubjects' => count(array_filter($progress, fn (array $p) => $p['completed'])),
            'requiredSubjects' => count($progress),
            'reason' => match (true) {
                $mine !== null => null,
                $required[Test::LEVEL_EASY]->isEmpty() => 'no_subjects',
                default => 'incomplete',
            },
            'progress' => $progress,
        ];
    }

    /**
     * Viewer's standing for a specific difficulty level (`easy` | `medium` | `hard`).
     *
     * @param  array<string, Collection<int, Subject>>  $required
     * @param  array<string, mixed>|null  $mine
     * @return array<string, mixed>
     */
    private function viewerStandingForLevel(User $viewer, array $required, string $level, int $points, ?array $mine, bool $withBadges): array
    {
        $subjects = $required[$level] ?? collect();
        $subjectIds = $subjects->modelKeys();
        $rows = $subjectIds === [] ? collect() : DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_results.user_id', $viewer->id)
            ->whereIn('test_attempts.status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED])
            ->where('tests.level', $level)
            ->whereIn('tests.subject_id', $subjectIds)
            ->groupBy('tests.subject_id')
            ->selectRaw('tests.subject_id, COUNT(*) AS tests, MAX(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS best')
            ->get()
            ->keyBy('subject_id');

        $progress = $subjects->map(function (Subject $s) use ($rows) {
            $r = $rows->get($s->id);

            return [
                'subjectId' => (string) $s->id,
                'name' => $s->name,
                'icon' => $s->icon,
                'open' => true,
                'completed' => $r !== null,
                'best' => $r ? round((float) $r->best, 2) : null,
                'tests' => $r ? (int) $r->tests : 0,
            ];
        })->values()->all();

        return [
            'ranked' => $mine !== null,
            'rank' => $mine['rank'] ?? null,
            'points' => $points,
            'badge' => $withBadges ? $this->badges->brief($points) : null,
            'level' => $level,
            'percentage' => $mine['percentage'] ?? null,
            'obtained' => $mine['obtained'] ?? null,
            'maxMarks' => $mine['maxMarks'] ?? null,
            'accuracy' => $mine['accuracy'] ?? null,
            'averagePercentage' => $mine['averagePercentage'] ?? null,
            'progressLevel' => $level,
            'completedSubjects' => count(array_filter($progress, fn (array $p) => $p['completed'])),
            'requiredSubjects' => count($progress),
            'reason' => match (true) {
                $mine !== null => null,
                $subjects->isEmpty() => 'no_subjects',
                default => 'incomplete',
            },
            'progress' => $progress,
        ];
    }

    /** A student's full name as shown (see User::displayName), for rows read without the User model. */
    public static function displayName(string $name): string
    {
        return User::displayName($name);
    }
}
