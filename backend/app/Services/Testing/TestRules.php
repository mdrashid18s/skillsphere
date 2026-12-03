<?php

namespace App\Services\Testing;

use App\Models\EntranceExam;
use App\Models\PlatformSetting;
use App\Models\SchoolClass;
use App\Models\Subject;

/**
 * Test rules, all controlled by the super admin:
 *  - global rules (question count, duration, marking) in platform_settings('test_rules'),
 *  - practice test settings (and the old full mock test's) in platform_settings('test_modes'),
 *  - screen lock (full screen + tab check) and warnings in platform_settings('test_integrity'),
 *  - per-course overrides (a class or an entrance exam) in platform_settings('course_test_rules').
 * Defaults come from config/testing.php. Each attempt's `tests` row snapshots the rules in force
 * when it started, so changes never affect attempts already running.
 */
class TestRules
{
    public const KEY = 'test_rules';

    public const MODES_KEY = 'test_modes';

    public const COURSES_KEY = 'course_test_rules';

    /** Screen lock during a test: full screen + tab check, and warnings before it auto-submits. */
    public const INTEGRITY_KEY = 'test_integrity';

    /** Fields a course may override (snake_case => camelCase). */
    public const COURSE_FIELDS = [
        'total_questions' => 'totalQuestions',
        'duration_minutes' => 'durationMinutes',
        'marks_per_question' => 'marksPerQuestion',
        'negative_marks' => 'negativeMarks',
        'mock_questions' => 'mockQuestions',
        'mock_minutes' => 'mockMinutes',
        'practice_questions' => 'practiceQuestions',
        'practice_minutes' => 'practiceMinutes',
        'screen_lock' => 'screenLock',
        'max_warnings' => 'maxWarnings',
    ];

    /**
     * Screen lock for a course's tests: whether the test runs in full screen with the tab check,
     * and how many warnings a student gets before leaving the screen submits the test (0 = at once).
     *
     * @return array{screen_lock: bool, max_warnings: int}
     */
    public function integrity(?int $classId = null, ?int $examId = null): array
    {
        $global = $this->globalIntegrity();
        $override = array_intersect_key($this->courseOverride($classId, $examId), $global);
        $merged = array_merge($global, $override);

        return ['screen_lock' => (bool) $merged['screen_lock'], 'max_warnings' => (int) $merged['max_warnings']];
    }

    /**
     * Rules for a normal (topic) test, with the course override applied when one is given.
     *
     * @return array{total_questions: int, duration_minutes: int, marks_per_question: int, negative_marks: int}
     */
    public function get(?int $classId = null, ?int $examId = null): array
    {
        $global = $this->globalRules();
        $override = array_intersect_key($this->courseOverride($classId, $examId), $global);

        return array_map('intval', array_merge($global, $override));
    }

    /**
     * Practice test (and the old full mock test) settings, with the course override applied when one is given.
     *
     * @return array{mock_questions: int, mock_minutes: int, practice_questions: int, practice_minutes: int}
     */
    public function modes(?int $classId = null, ?int $examId = null): array
    {
        $global = $this->globalModes();
        $override = array_intersect_key($this->courseOverride($classId, $examId), $global);

        return array_map('intval', array_merge($global, $override));
    }

    /**
     * The class / exam a subject belongs to.
     *
     * @return array{0: ?int, 1: ?int}
     */
    public function courseOf(Subject $subject): array
    {
        return [$subject->class_id ? (int) $subject->class_id : null, $subject->entrance_exam_id ? (int) $subject->entrance_exam_id : null];
    }

    /** camelCase shape used by the student API (TestSummaryConfig plus the full mock test). */
    public function toApi(?int $classId = null, ?int $examId = null): array
    {
        $r = $this->get($classId, $examId);
        $m = $this->modes($classId, $examId);
        $i = $this->integrity($classId, $examId);

        return [
            'totalQuestions' => $r['total_questions'],
            'durationMinutes' => $r['duration_minutes'],
            'marksPerQuestion' => $r['marks_per_question'],
            'negativeMarks' => $r['negative_marks'],
            'mockQuestions' => $m['mock_questions'],
            'mockMinutes' => $m['mock_minutes'],
            'practiceQuestions' => $m['practice_questions'],
            'practiceMinutes' => $m['practice_minutes'],
            'screenLock' => $i['screen_lock'],
            'maxWarnings' => $i['max_warnings'],
        ];
    }

    /** Everything the admin page edits: global rules, full mock test settings and every course with its override. */
    public function adminApi(): array
    {
        $g = $this->globalRules();
        $m = $this->globalModes();
        $i = $this->globalIntegrity();
        $overrides = (array) PlatformSetting::get(self::COURSES_KEY, []);

        $course = fn (string $type, int $id, string $name) => [
            'type' => $type,
            'id' => (string) $id,
            'name' => $name,
            'override' => $this->toCamel($overrides["{$type}:{$id}"] ?? []) ?: null,
        ];

        return [
            'totalQuestions' => $g['total_questions'],
            'durationMinutes' => $g['duration_minutes'],
            'marksPerQuestion' => $g['marks_per_question'],
            'negativeMarks' => $g['negative_marks'],
            'mockQuestions' => $m['mock_questions'],
            'mockMinutes' => $m['mock_minutes'],
            'practiceQuestions' => $m['practice_questions'],
            'practiceMinutes' => $m['practice_minutes'],
            'screenLock' => (bool) $i['screen_lock'],
            'maxWarnings' => (int) $i['max_warnings'],
            'courses' => [
                ...SchoolClass::query()->orderBy('level')->get()->map(fn (SchoolClass $c) => $course('class', $c->id, $c->name))->all(),
                ...EntranceExam::query()->orderBy('id')->get()->map(fn (EntranceExam $e) => $course('exam', $e->id, $e->short_name))->all(),
            ],
        ];
    }

    /** Save the global rules and (when sent) the full mock test settings. */
    public function update(array $camel, ?int $userId): array
    {
        PlatformSetting::put(self::KEY, [
            'total_questions' => (int) $camel['totalQuestions'],
            'duration_minutes' => (int) $camel['durationMinutes'],
            'marks_per_question' => (int) $camel['marksPerQuestion'],
            'negative_marks' => (int) $camel['negativeMarks'],
        ], $userId);

        $modeFields = ['mockQuestions' => 'mock_questions', 'mockMinutes' => 'mock_minutes', 'practiceQuestions' => 'practice_questions', 'practiceMinutes' => 'practice_minutes'];
        $sent = array_intersect_key($camel, $modeFields);
        if ($sent) {
            $modes = $this->globalModes();
            foreach ($sent as $k => $v) {
                $modes[$modeFields[$k]] = (int) $v;
            }
            PlatformSetting::put(self::MODES_KEY, $modes, $userId);
        }

        if (array_key_exists('screenLock', $camel) || array_key_exists('maxWarnings', $camel)) {
            $integrity = $this->globalIntegrity();
            if (array_key_exists('screenLock', $camel)) {
                $integrity['screen_lock'] = (bool) $camel['screenLock'];
            }
            if (array_key_exists('maxWarnings', $camel)) {
                $integrity['max_warnings'] = (int) $camel['maxWarnings'];
            }
            PlatformSetting::put(self::INTEGRITY_KEY, $integrity, $userId);
        }

        return $this->adminApi();
    }

    /** Save (or, with no values, remove) one course's override. */
    public function updateCourse(string $type, int $id, array $camel, ?int $userId): array
    {
        $values = [];
        foreach (self::COURSE_FIELDS as $snake => $c) {
            if (isset($camel[$c]) && $camel[$c] !== '') {
                $values[$snake] = (int) $camel[$c];
            }
        }

        $all = (array) PlatformSetting::get(self::COURSES_KEY, []);
        if ($values) {
            $all["{$type}:{$id}"] = $values;
        } else {
            unset($all["{$type}:{$id}"]);
        }
        PlatformSetting::put(self::COURSES_KEY, $all, $userId);

        return $this->adminApi();
    }

    /** @return array{total_questions: int, duration_minutes: int, marks_per_question: int, negative_marks: int} */
    private function globalRules(): array
    {
        $defaults = [
            'total_questions' => (int) (config('course_settings.test_rules.total_questions') ?? config('testing.total_questions', 50)),
            'duration_minutes' => (int) (config('course_settings.test_rules.duration_minutes') ?? config('testing.duration_minutes', 60)),
            'marks_per_question' => (int) (config('course_settings.test_rules.marks_per_question') ?? config('testing.marks_per_question', 4)),
            'negative_marks' => (int) (config('course_settings.test_rules.negative_marks') ?? config('testing.negative_marks', 1)),
        ];

        return array_map('intval', array_merge($defaults, array_intersect_key((array) PlatformSetting::get(self::KEY, []), $defaults)));
    }

    /** @return array{mock_questions: int, mock_minutes: int, practice_questions: int, practice_minutes: int} */
    private function globalModes(): array
    {
        $defaults = [
            'mock_questions' => (int) config('testing.mock_questions', 90),
            'mock_minutes' => (int) config('testing.mock_minutes', 120),
            'practice_questions' => (int) config('testing.practice_questions', 30),
            'practice_minutes' => (int) config('testing.practice_minutes', 40),
        ];

        return array_map('intval', array_merge($defaults, array_intersect_key((array) PlatformSetting::get(self::MODES_KEY, []), $defaults)));
    }

    /** @return array{screen_lock: int, max_warnings: int} */
    private function globalIntegrity(): array
    {
        $defaults = [
            'screen_lock' => (int) (bool) config('testing.screen_lock', true),
            'max_warnings' => (int) config('testing.max_warnings', 3),
        ];

        return array_map('intval', array_merge($defaults, array_intersect_key((array) PlatformSetting::get(self::INTEGRITY_KEY, []), $defaults)));
    }

    /** @return array<string, int> */
    private function courseOverride(?int $classId, ?int $examId): array
    {
        $key = $classId ? "class:{$classId}" : ($examId ? "exam:{$examId}" : null);

        return $key ? (array) (((array) PlatformSetting::get(self::COURSES_KEY, []))[$key] ?? []) : [];
    }

    /** @return array<string, int|bool> */
    private function toCamel(array $snake): array
    {
        $out = [];
        foreach (self::COURSE_FIELDS as $s => $c) {
            if (isset($snake[$s])) {
                $out[$c] = $s === 'screen_lock' ? (bool) $snake[$s] : (int) $snake[$s];
            }
        }

        return $out;
    }
}
