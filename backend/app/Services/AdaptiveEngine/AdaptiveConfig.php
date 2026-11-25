<?php

namespace App\Services\AdaptiveEngine;

use App\Models\DifficultySetting;
use App\Models\PlatformSetting;

/** Resolves engine configuration: config/testing.php ← platform_settings('adaptive') ← per-scope overrides. */
class AdaptiveConfig
{
    public const SETTING_KEY = 'adaptive';

    /** @return array<string, mixed> */
    public function global(): array
    {
        return array_merge(config('testing.adaptive'), (array) PlatformSetting::get(self::SETTING_KEY, []));
    }

    /** @return array<string, mixed> */
    public function forScope(?DifficultySetting $scope): array
    {
        return array_merge($this->global(), (array) ($scope?->config ?? []));
    }

    public function update(array $values, ?int $userId): array
    {
        $allowed = ['strategy', 'min_sample_size', 'min_unique_students', 'increase_threshold', 'decrease_threshold', 'max_step', 'window_days', 'personal_weight'];
        PlatformSetting::put(self::SETTING_KEY, array_intersect_key($values, array_flip($allowed)), $userId);

        return $this->global();
    }
}
