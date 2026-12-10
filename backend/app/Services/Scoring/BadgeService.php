<?php

namespace App\Services\Scoring;

use App\Models\BadgeUnlock;
use App\Models\EntranceExam;
use App\Models\PointTransaction;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Student points & badges (rules: BadgeRules — config/badges.php, changed in the admin panel).
 *
 * After every submitted test that earns points (an eligible class or exam, taken free or with an
 * eligible plan) the final percentage, rounded to a whole number, earns points from the rule table.
 * Points add up for life and are never taken away; the badge (Bronze 1 … Grand Master) always
 * follows the lifetime total, not the latest test.
 */
class BadgeService
{
    public function __construct(private readonly BadgeRules $rules) {}

    /** The rules in use (admin settings over the config defaults). */
    public function rules(): array
    {
        return $this->rules->all();
    }

    /** Points for a test percentage (0–100, rounded half up to a whole number first). */
    public function pointsFor(float $percentage, ?array $rules = null): int
    {
        $pct = self::wholePercent($percentage);
        foreach (($rules ?? $this->rules())['points'] as $rule) {
            if ($pct >= $rule['min'] && $pct <= $rule['max']) {
                return (int) $rule['points'];
            }
        }

        return 0;
    }

    public static function wholePercent(float $percentage): int
    {
        return (int) max(0, min(100, round($percentage, 0, PHP_ROUND_HALF_UP)));
    }

    /**
     * Every badge level in order, e.g. Bronze 1 (0–99) … Diamond 5 (1900–1999), Master, Grand Master.
     *
     * @return list<array{tier: string, tierName: string, level: int, label: string, min: int, max: int|null, image: string|null, color: string|null}>
     */
    public function levels(?array $rules = null): array
    {
        $tiers = array_values(($rules ?? $this->rules())['tiers']);
        $out = [];
        foreach ($tiers as $i => $tier) {
            $levels = max(1, (int) ($tier['levels'] ?? 1));
            $nextFrom = $tiers[$i + 1]['from'] ?? null;
            for ($l = 1; $l <= $levels; $l++) {
                $min = (int) $tier['from'] + ($l - 1) * (int) ($tier['step'] ?? 0);
                $max = $l < $levels ? $min + (int) $tier['step'] - 1 : ($nextFrom !== null ? $nextFrom - 1 : null);
                $out[] = [
                    'tier' => $tier['key'],
                    'tierName' => $tier['name'],
                    'level' => $l,
                    'label' => $levels > 1 ? "{$tier['name']} {$l}" : $tier['name'],
                    'min' => $min,
                    'max' => $max,
                    'image' => $tier['levelImages'][$l] ?? $tier['image'] ?? null,
                    'color' => $tier['color'] ?? null,
                ];
            }
        }

        return $out;
    }

    /**
     * The badge for a lifetime total, the next one and the progress towards it.
     *
     * @param  list<array<string, mixed>>|null  $levels
     * @return array{current: array<string, mixed>, next: array<string, mixed>|null, remaining: int, progress: int}
     */
    public function badgeFor(int $total, ?array $levels = null): array
    {
        $levels ??= $this->levels();
        $index = 0;
        foreach ($levels as $i => $l) {
            if ($total >= $l['min']) {
                $index = $i;
            }
        }
        $current = $levels[$index];
        $next = $levels[$index + 1] ?? null;
        $span = $next ? max(1, $next['min'] - $current['min']) : 1;

        return [
            'current' => $current,
            'next' => $next,
            'remaining' => $next ? max(0, $next['min'] - $total) : 0,
            'progress' => $next ? (int) min(100, max(0, floor(($total - $current['min']) / $span * 100))) : 100,
        ];
    }

    /**
     * Whether a test earns points: the system is on, the test is for an eligible class or entrance
     * exam, and it was taken free (if free tests count) or with an eligible plan.
     */
    public function isEligible(TestAttempt $attempt, ?array $rules = null): bool
    {
        $rules ??= $this->rules();
        $test = $attempt->test;
        if (! $rules['enabled'] || ! $test) {
            return false;
        }

        $course = $test->class_id
            ? in_array((int) SchoolClass::query()->whereKey($test->class_id)->value('level'), $rules['class_levels'], true)
            : ($test->entrance_exam_id && in_array((int) $test->entrance_exam_id, $rules['exam_ids'], true));
        if (! $course) {
            return false;
        }

        if (! $attempt->subscription_id) {
            return $rules['free_tests'];
        }

        return $rules['all_plans']
            || in_array((int) Subscription::query()->whereKey($attempt->subscription_id)->value('plan_id'), $rules['plan_ids'], true);
    }

    /** Whether the student's own course (from My Profile) is one that earns points. */
    public function isEligibleStudent(User $user, ?array $rules = null): bool
    {
        $rules ??= $this->rules();
        if (! $rules['enabled']) {
            return false;
        }
        $profile = $user->loadMissing('profile')->profile;
        $level = (int) ($profile?->current_class ?? 0);
        if ($level > 0 && in_array($level, $rules['class_levels'], true)) {
            return true;
        }

        return $profile?->target_exam && $rules['exam_ids']
            && EntranceExam::query()->whereIn('id', $rules['exam_ids'])->where('short_name', $profile->target_exam)->exists();
    }

    /** Whether a leaderboard (one class or exam) shows points & badges. */
    public function showsOnLeaderboard(string $category, int $id): bool
    {
        $rules = $this->rules();
        if (! $rules['enabled']) {
            return false;
        }

        return $category === 'class'
            ? in_array((int) SchoolClass::query()->whereKey($id)->value('level'), $rules['class_levels'], true)
            : in_array($id, $rules['exam_ids'], true);
    }

    /**
     * Award the points of a just-graded test. One award per attempt (a repeated event does nothing);
     * the total and badge are updated in the same transaction, and every level reached is recorded.
     */
    public function award(TestAttempt $attempt, TestResult $result, bool $celebrate = true, ?array $rules = null): ?PointTransaction
    {
        $rules ??= $this->rules();
        $attempt->loadMissing('test');
        if (! $this->isEligible($attempt, $rules) || PointTransaction::query()->where('test_attempt_id', $attempt->id)->exists()) {
            return null;
        }
        $percentage = InsightsService::percent($result);

        return DB::transaction(function () use ($attempt, $percentage, $celebrate, $rules) {
            $tx = PointTransaction::query()->create([
                'user_id' => $attempt->user_id,
                'test_attempt_id' => $attempt->id,
                'percentage' => self::wholePercent($percentage),
                'points_awarded' => $this->pointsFor($percentage, $rules),
                'source' => 'test',
            ]);
            $user = User::query()->whereKey($attempt->user_id)->lockForUpdate()->firstOrFail();
            $this->applyTotal($user, (int) $user->total_points + $tx->points_awarded, $this->levels($rules), $celebrate);

            return $tx;
        });
    }

    /** Award the tests a student submitted before points existed (no celebration for those). Returns how many. */
    public function backfill(User $user, ?array $rules = null): int
    {
        $rules ??= $this->rules();
        $n = 0;
        TestAttempt::query()->where('user_id', $user->id)->whereHas('result')->whereDoesntHave('pointTransaction')
            ->with(['test', 'result'])->orderBy('id')
            ->each(function (TestAttempt $a) use (&$n, $rules) {
                if ($this->award($a, $a->result, celebrate: false, rules: $rules)) {
                    $n++;
                }
            });

        return $n;
    }

    /**
     * Rebuild a student's points from their awards with the current rules (after the rules change).
     * New levels reached this way are recorded as already seen (no celebration for old tests).
     */
    public function recalculate(User $user, ?array $rules = null): int
    {
        $rules ??= $this->rules();

        return DB::transaction(function () use ($user, $rules) {
            $total = 0;
            foreach (PointTransaction::query()->where('user_id', $user->id)->get() as $tx) {
                $points = $this->pointsFor($tx->percentage, $rules);
                if ($points !== $tx->points_awarded) {
                    $tx->update(['points_awarded' => $points]);
                }
                $total += $points;
            }
            $this->applyTotal(User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail(), $total, $this->levels($rules), celebrate: false);

            return $total;
        });
    }

    /**
     * Everyone at once with the current rules: award past tests that now earn points, then rebuild
     * every total and badge.
     *
     * @return array{students: int, awarded: int}
     */
    public function recalculateEveryone(): array
    {
        $rules = $this->rules();
        $ids = TestResult::query()->distinct()->pluck('user_id');
        $awarded = 0;
        User::query()->whereIn('id', $ids)->each(function (User $u) use (&$awarded, $rules) {
            $awarded += $this->backfill($u, $rules);
            $this->recalculate($u, $rules);
        });

        return ['students' => $ids->count(), 'awarded' => $awarded];
    }

    /**
     * Store the total and badge, and record each level between the old and the new badge.
     *
     * @param  list<array<string, mixed>>  $levels
     */
    private function applyTotal(User $user, int $total, array $levels, bool $celebrate = true): void
    {
        $before = $this->badgeFor((int) $user->total_points, $levels)['current'];
        $after = $this->badgeFor($total, $levels)['current'];
        $user->forceFill(['total_points' => $total, 'badge_tier' => $after['tier'], 'badge_level' => $after['level']])->save();

        // The first badge (Bronze 1) is everyone's starting badge; record it once, without a celebration.
        BadgeUnlock::query()->firstOrCreate(
            ['user_id' => $user->id, 'badge_tier' => $levels[0]['tier'], 'badge_level' => $levels[0]['level']],
            ['points' => 0, 'unlocked_at' => now(), 'seen_at' => now()],
        );
        foreach ($levels as $level) {
            if ($level['min'] > $before['min'] && $level['min'] <= $after['min']) {
                BadgeUnlock::query()->firstOrCreate(
                    ['user_id' => $user->id, 'badge_tier' => $level['tier'], 'badge_level' => $level['level']],
                    ['points' => $total, 'unlocked_at' => now(), 'seen_at' => $celebrate ? null : now()],
                );
            }
        }
    }

    /**
     * Everything the student's pages show: badge, total, next goal, the full collection (unlocked or
     * locked), the points history and any new unlocks to celebrate.
     *
     * @return array<string, mixed>
     */
    public function summary(User $user): array
    {
        $rules = $this->rules();
        $levels = $this->levels($rules);
        // Read fresh: the signed-in user object may be older than the last award.
        $total = (int) User::query()->whereKey($user->id)->value('total_points');
        $badge = $this->badgeFor($total, $levels);
        $unlocked = BadgeUnlock::query()->where('user_id', $user->id)->get()->keyBy(fn ($u) => "{$u->badge_tier}:{$u->badge_level}");
        $present = fn (array $l) => ['tier' => $l['tier'], 'tierName' => $l['tierName'], 'level' => $l['level'], 'label' => $l['label'], 'min' => $l['min'], 'max' => $l['max'], 'image' => $l['image'], 'color' => $l['color']];

        return [
            'enabled' => $rules['enabled'],
            'eligible' => $this->isEligibleStudent($user, $rules),
            'totalPoints' => $total,
            'badge' => $present($badge['current']),
            'next' => $badge['next'] ? $present($badge['next']) : null,
            'remaining' => $badge['remaining'],
            'progress' => $badge['progress'],
            'collection' => array_map(fn ($l) => $present($l) + [
                'unlocked' => $total >= $l['min'],
                'unlockedAt' => $unlocked->get("{$l['tier']}:{$l['level']}")?->unlocked_at?->toIso8601String(),
            ], $levels),
            'history' => PointTransaction::query()->where('user_id', $user->id)->with('attempt.test:id,title')->latest('id')->limit(100)->get()
                ->map(fn (PointTransaction $t) => [
                    'testTitle' => $t->attempt?->test?->title,
                    'attemptId' => $t->attempt?->public_id,
                    'date' => $t->created_at?->toIso8601String(),
                    'percentage' => $t->percentage,
                    'points' => $t->points_awarded,
                ])->values()->all(),
            'testsCounted' => PointTransaction::query()->where('user_id', $user->id)->count(),
            'newUnlocks' => BadgeUnlock::query()->where('user_id', $user->id)->whereNull('seen_at')->orderBy('id')->get()
                ->map(fn (BadgeUnlock $u) => collect($levels)->first(fn ($l) => $l['tier'] === $u->badge_tier && $l['level'] === $u->badge_level))
                ->filter()->map($present)->values()->all(),
            'rules' => $rules['points'],
        ];
    }

    /** The celebration was shown: don't show it again. */
    public function markSeen(User $user): void
    {
        BadgeUnlock::query()->where('user_id', $user->id)->whereNull('seen_at')->update(['seen_at' => now()]);
    }

    /**
     * Badge label and picture for a total (leaderboard rows, profile header).
     *
     * @param  list<array<string, mixed>>|null  $levels
     */
    public function brief(int $total, ?array $levels = null): array
    {
        $c = $this->badgeFor($total, $levels)['current'];

        return ['label' => $c['label'], 'tier' => $c['tier'], 'image' => $c['image'], 'color' => $c['color']];
    }
}
