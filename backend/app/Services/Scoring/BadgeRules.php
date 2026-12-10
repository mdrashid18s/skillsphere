<?php

namespace App\Services\Scoring;

use App\Models\PlatformSetting;

/**
 * The points & badges rules: the defaults in config/badges.php, changed by the admin panel
 * (Points & Badges page, saved in platform_settings under "badges").
 *
 *  - enabled: the whole system on or off;
 *  - who earns points: class levels, entrance exams, free tests (no plan) and paid plans
 *    (every plan, or only the chosen ones);
 *  - points: points for a test's whole-number percentage, as min–max bands;
 *  - tiers: Bronze … Grand Master in order. Each tier starts where the one before ends
 *    (start + levels × points per level), so only levels and points per level are stored.
 */
class BadgeRules
{
    public const SETTING_KEY = 'badges';

    /**
     * @return array{enabled: bool, class_levels: list<int>, exam_ids: list<int>, free_tests: bool, all_plans: bool, plan_ids: list<int>, points: list<array{min: int, max: int, points: int}>, tiers: list<array{key: string, name: string, from: int, levels: int, step: int|null, image: string|null, color: string|null, levelImages?: array<int, string>}>}
     */
    public function all(): array
    {
        $saved = (array) PlatformSetting::get(self::SETTING_KEY, []);
        $ints = fn ($list) => array_values(array_unique(array_map('intval', (array) $list)));

        return [
            'enabled' => (bool) ($saved['enabled'] ?? config('badges.enabled', true)),
            'class_levels' => $ints($saved['class_levels'] ?? config('badges.class_levels', [])),
            'exam_ids' => $ints($saved['exam_ids'] ?? config('badges.exam_ids', [])),
            'free_tests' => (bool) ($saved['free_tests'] ?? config('badges.free_tests', true)),
            'all_plans' => (bool) ($saved['all_plans'] ?? config('badges.all_plans', true)),
            'plan_ids' => $ints($saved['plan_ids'] ?? config('badges.plan_ids', [])),
            'points' => $this->points($saved['points'] ?? null),
            'tiers' => $this->tiers((array) ($saved['tiers'] ?? [])),
        ];
    }

    /**
     * Save the admin's rules (only the known keys; tier keys, pictures and order stay as in the config).
     *
     * @param  array<string, mixed>  $values
     */
    public function update(array $values, ?int $userId = null): array
    {
        $tiers = [];
        foreach ((array) ($values['tiers'] ?? []) as $t) {
            $tiers[$t['key']] = ['name' => (string) $t['name'], 'levels' => (int) $t['levels'], 'step' => (int) $t['step'], 'color' => $t['color'] ?? null];
        }
        $points = array_map(fn ($r) => ['min' => (int) $r['min'], 'max' => (int) $r['max'], 'points' => (int) $r['points']], (array) $values['points']);
        usort($points, fn ($a, $b) => $b['min'] <=> $a['min']);

        PlatformSetting::put(self::SETTING_KEY, [
            'enabled' => (bool) $values['enabled'],
            'class_levels' => array_values(array_map('intval', (array) $values['class_levels'])),
            'exam_ids' => array_values(array_map('intval', (array) $values['exam_ids'])),
            'free_tests' => (bool) $values['free_tests'],
            'all_plans' => (bool) $values['all_plans'],
            'plan_ids' => array_values(array_map('intval', (array) $values['plan_ids'])),
            'points' => $points,
            'tiers' => $tiers,
        ], $userId);

        return $this->all();
    }

    /** Back to the rules in config/badges.php. */
    public function reset(?int $userId = null): array
    {
        PlatformSetting::put(self::SETTING_KEY, [], $userId);

        return $this->all();
    }

    /** @return list<array{min: int, max: int, points: int}> highest band first */
    private function points(mixed $saved): array
    {
        $rows = is_array($saved) && $saved !== [] ? $saved : config('badges.points', []);
        $rows = array_map(fn ($r) => ['min' => (int) $r['min'], 'max' => (int) $r['max'], 'points' => (int) $r['points']], array_values($rows));
        usort($rows, fn ($a, $b) => $b['min'] <=> $a['min']);

        return $rows;
    }

    /**
     * The config tiers with the admin's names, levels, points per level and colours; each tier
     * starts where the previous one ends.
     *
     * @param  array<string, array<string, mixed>>  $saved
     */
    private function tiers(array $saved): array
    {
        $out = [];
        $from = 0;
        foreach (array_values(config('badges.tiers', [])) as $i => $tier) {
            $edit = (array) ($saved[$tier['key']] ?? []);
            $tier['name'] = (string) ($edit['name'] ?? $tier['name']);
            $tier['levels'] = max(1, (int) ($edit['levels'] ?? $tier['levels'] ?? 1));
            $tier['step'] = array_key_exists('step', $edit) ? (int) $edit['step'] : ($tier['step'] ?? null);
            $tier['color'] = $edit['color'] ?? $tier['color'] ?? null;
            $tier['from'] = $i === 0 ? 0 : $from;
            $from = $tier['from'] + $tier['levels'] * max(1, (int) ($tier['step'] ?? 1));
            $out[] = $tier;
        }

        return $out;
    }
}
