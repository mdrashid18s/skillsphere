<?php

namespace App\Services\Testing;

use App\Models\PlatformSetting;

/**
 * Test rules (question count, duration, marking). Defaults come from config/testing.php;
 * admins override them in platform_settings('test_rules'). Each attempt's `tests` row snapshots
 * the rules in force when it started, so changes never affect attempts already running.
 */
class TestRules
{
    public const KEY = 'test_rules';

    /** @return array{total_questions: int, duration_minutes: int, marks_per_question: int, negative_marks: int} */
    public function get(): array
    {
        $defaults = [
            'total_questions' => (int) config('testing.total_questions'),
            'duration_minutes' => (int) config('testing.duration_minutes'),
            'marks_per_question' => (int) config('testing.marks_per_question'),
            'negative_marks' => (int) config('testing.negative_marks'),
        ];

        return array_map('intval', array_merge($defaults, array_intersect_key((array) PlatformSetting::get(self::KEY, []), $defaults)));
    }

    /** camelCase shape used by the API (TestSummaryConfig). */
    public function toApi(): array
    {
        $r = $this->get();

        return [
            'totalQuestions' => $r['total_questions'],
            'durationMinutes' => $r['duration_minutes'],
            'marksPerQuestion' => $r['marks_per_question'],
            'negativeMarks' => $r['negative_marks'],
        ];
    }

    public function update(array $camel, ?int $userId): array
    {
        PlatformSetting::put(self::KEY, [
            'total_questions' => (int) $camel['totalQuestions'],
            'duration_minutes' => (int) $camel['durationMinutes'],
            'marks_per_question' => (int) $camel['marksPerQuestion'],
            'negative_marks' => (int) $camel['negativeMarks'],
        ], $userId);

        return $this->toApi();
    }
}
