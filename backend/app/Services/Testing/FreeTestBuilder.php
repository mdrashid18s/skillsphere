<?php

namespace App\Services\Testing;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestQuestion;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The free tests: every class and every entrance exam gets the same 5 admin-managed free tests, one
 * subject each, so every student of that course sits the same papers.
 *
 *  - The 5 main subjects of the course give one test each (60% hard, 25% medium, 15% easy). Where a
 *    class has more than 5 subjects, the optional languages (Urdu, then Sanskrit) are left out.
 *  - A course with fewer than 5 subjects (most entrance exams) makes up the rest with harder tests
 *    (80% hard, 15% medium, 5% easy) of its main subject: NEET Biology, JEE and BITSAT Mathematics.
 *
 * Questions run easy → medium → hard; none repeats across a course's free tests. Question count,
 * time and marking follow the course's Test Rules. Idempotent: a course's tests are made once and
 * then left to the admin.
 */
class FreeTestBuilder
{
    public const TESTS_PER_COURSE = 5;

    /** Share of each level in a subject's free test. */
    public const MIX = ['hard' => 0.60, 'medium' => 0.25, 'easy' => 0.15];

    /** Share of each level in the extra main-subject tests of a course with fewer than 5 subjects. */
    public const HARD_MIX = ['hard' => 0.80, 'medium' => 0.15, 'easy' => 0.05];

    /** Optional languages left out (in this order) while a class has more than 5 subjects. */
    public const OPTIONAL_SUBJECTS = ['urdu', 'sanskrit'];

    /** The main subject of each entrance exam (by slug), used for the extra hard tests. */
    public const MAIN_SUBJECT = ['neet' => 'biology', 'jee-main' => 'mathematics', 'jee-adv' => 'mathematics', 'bitsat' => 'mathematics'];

    /** Old free tests replaced by the subject-wise ones: platform-wide, and per course with mixed subjects. */
    public const LEGACY_SCOPE_PREFIX = 'curated:free:';

    public function __construct(private readonly TestRules $rules) {}

    /**
     * Make the missing free tests of every active class and exam, and take the old free tests
     * off the student list (kept for their results).
     *
     * @return array{created: int, courses: int, retired: int}
     */
    public function buildAll(): array
    {
        $retired = $this->retireLegacy();
        $created = 0;
        $courses = 0;
        foreach (SchoolClass::query()->where('is_active', true)->orderBy('level')->get() as $class) {
            $created += $this->buildFor($class);
            $courses++;
        }
        foreach (EntranceExam::query()->where('is_active', true)->orderBy('id')->get() as $exam) {
            $created += $this->buildFor($exam);
            $courses++;
        }

        return ['created' => $created, 'courses' => $courses, 'retired' => $retired];
    }

    /** Make the missing free tests (1–5) of one class or exam. Returns how many were made. */
    public function buildFor(SchoolClass|EntranceExam $course): int
    {
        $isClass = $course instanceof SchoolClass;
        $rules = $isClass ? $this->rules->get($course->id) : $this->rules->get(null, $course->id);
        $count = max(1, (int) $rules['total_questions']);

        // Questions already used by this course's free tests are not given again.
        $existing = Test::query()->where('scope_key', 'like', $this->scopePrefix($course).'%')->get();
        $used = TestQuestion::query()->whereIn('test_id', $existing->modelKeys())->pluck('question_id')->all();

        $made = 0;
        foreach ($this->plan($course) as $n => [$subject, $hard]) {
            $scopeKey = $this->scopePrefix($course).$n;
            if ($existing->contains('scope_key', $scopeKey)) {
                continue;
            }
            $questions = $this->pickQuestions($course, $subject, $count, $hard ? self::HARD_MIX : self::MIX, $used);
            if ($questions->isEmpty()) {
                continue;
            }
            $used = array_merge($used, $questions->pluck('id')->all());
            $title = "Free Test {$n} · {$subject->name}".($hard ? ' (Hard)' : '');
            $this->createTest($course, $subject, $scopeKey, $title, $questions, $rules);
            $made++;
        }

        return $made;
    }

    /**
     * The subject of each of the course's 5 free tests, numbered 1–5: its main subjects first, then
     * (when it has fewer than 5) harder tests of its main subject.
     *
     * @return array<int, array{0: Subject, 1: bool}> test number => [subject, is an extra hard test]
     */
    public function plan(SchoolClass|EntranceExam $course): array
    {
        $subjects = $this->mainSubjects($course);
        if ($subjects->isEmpty()) {
            return [];
        }
        $main = $course instanceof EntranceExam
            ? ($subjects->firstWhere('slug', self::MAIN_SUBJECT[$course->slug] ?? null) ?? $subjects->first())
            : $subjects->first();

        $plan = [];
        for ($n = 1; $n <= self::TESTS_PER_COURSE; $n++) {
            $plan[$n] = $n <= $subjects->count() ? [$subjects[$n - 1], false] : [$main, true];
        }

        return $plan;
    }

    /**
     * Up to 5 subjects of the course, in catalog order; the optional languages are dropped first.
     *
     * @return Collection<int, Subject>
     */
    private function mainSubjects(SchoolClass|EntranceExam $course): Collection
    {
        $subjects = Subject::query()
            ->where($course instanceof SchoolClass ? 'class_id' : 'entrance_exam_id', $course->id)
            ->where('is_active', true)
            ->orderBy('display_order')->orderBy('id')->get();
        foreach (self::OPTIONAL_SUBJECTS as $slug) {
            if ($subjects->count() > self::TESTS_PER_COURSE) {
                $subjects = $subjects->reject(fn (Subject $s) => $s->slug === $slug);
            }
        }

        return $subjects->take(self::TESTS_PER_COURSE)->values();
    }

    /**
     * The number of questions of each level in a test of $count questions (hard and medium rounded, easy the rest).
     *
     * @param  array{hard: float, medium: float, easy: float}  $mix
     * @return array{easy: int, medium: int, hard: int}
     */
    public static function split(int $count, array $mix = self::MIX): array
    {
        $hard = (int) round($count * $mix['hard']);
        $medium = (int) round($count * $mix['medium']);

        return [
            'easy' => max(0, $count - $hard - $medium),
            'medium' => $medium,
            'hard' => $hard,
        ];
    }

    private function scopePrefix(SchoolClass|EntranceExam $course): string
    {
        return $course instanceof SchoolClass ? "free:class:{$course->id}:subject:" : "free:exam:{$course->id}:subject:";
    }

    /**
     * Random questions of the course's subject (no PYQs, none used before) in the given mix, ordered
     * easy → medium → hard. A level that runs short is made up from the next one.
     *
     * @param  array{hard: float, medium: float, easy: float}  $mix
     * @param  list<int>  $used
     * @return Collection<int, Question>
     */
    private function pickQuestions(SchoolClass|EntranceExam $course, Subject $subject, int $count, array $mix, array $used): Collection
    {
        $pool = fn (string $level, array $skip) => Question::query()
            ->where('status', 'active')
            ->where('source', '!=', Question::SOURCE_PYQ)
            ->where($course instanceof SchoolClass ? 'class_id' : 'entrance_exam_id', $course->id)
            ->where('subject_id', $subject->id)
            ->where('difficulty', $level)
            ->when($skip !== [], fn ($q) => $q->whereNotIn('id', $skip));

        $picked = collect();
        $skip = $used;
        $shortfall = 0;
        // Hard first, so a short level passes its gap down to medium, then easy.
        foreach (array_reverse(self::split($count, $mix), true) as $level => $want) {
            $rows = $pool($level, $skip)->inRandomOrder()->limit($want + $shortfall)->get();
            $shortfall = $want + $shortfall - $rows->count();
            $skip = array_merge($skip, $rows->modelKeys());
            $picked[$level] = $rows;
        }

        return collect(['easy', 'medium', 'hard'])
            ->flatMap(fn (string $level) => $picked[$level] ?? collect())
            ->values();
    }

    /**
     * @param  Collection<int, Question>  $questions
     * @param  array{total_questions: int, duration_minutes: int, marks_per_question: int, negative_marks: int}  $rules
     */
    private function createTest(SchoolClass|EntranceExam $course, Subject $subject, string $scopeKey, string $title, Collection $questions, array $rules): Test
    {
        $isClass = $course instanceof SchoolClass;
        $first = $questions->first();
        $mix = $questions->countBy('difficulty');

        return DB::transaction(function () use ($course, $isClass, $subject, $scopeKey, $title, $questions, $rules, $first, $mix) {
            $test = Test::query()->create([
                'is_admin_managed' => true,
                'category_id' => Category::idFor($isClass ? Category::CLASS_WISE : Category::ENTRANCE),
                'class_id' => $isClass ? $course->id : null,
                'entrance_exam_id' => $isClass ? null : $course->id,
                'subject_id' => $subject->id,
                'topic_id' => $first->topic_id,
                'subtopic_id' => $first->subtopic_id,
                'mode' => Test::MODE_CENTRALIZED,
                'level' => Test::LEVEL_HARD,
                'scope_key' => $scopeKey,
                'subject_ids' => [$subject->id],
                'topic_ids' => $questions->pluck('topic_id')->unique()->values()->all(),
                'title' => $title,
                'description' => sprintf(
                    '%s: the same paper for every student, %d easy, %d medium and %d hard questions, from easy to hard.',
                    $subject->name,
                    $mix['easy'] ?? 0,
                    $mix['medium'] ?? 0,
                    $mix['hard'] ?? 0,
                ),
                'status' => Test::STATUS_PUBLISHED,
                'access_type' => Test::ACCESS_FREE,
                'max_attempts' => 1,
                'total_questions' => $questions->count(),
                'duration_minutes' => (int) $rules['duration_minutes'],
                'marks_per_question' => (int) $rules['marks_per_question'],
                'negative_marks' => (int) $rules['negative_marks'],
                'published_at' => now(),
                'created_by' => User::query()->where('role', User::ROLE_SUPER_ADMIN)->value('id'),
            ]);

            $now = now();
            TestQuestion::query()->insert($questions->values()->map(fn (Question $q, int $i) => [
                'test_id' => $test->id,
                'question_id' => $q->id,
                'position' => $i + 1,
                'marks' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all());

            return $test;
        });
    }

    /**
     * Take the old free tests off the student list: the platform-wide ones (no class or exam) and the
     * earlier per-course ones that mixed every subject. One nobody has started is deleted; one with
     * attempts is unpublished so its results stay. Returns how many.
     */
    private function retireLegacy(): int
    {
        $old = Test::query()->adminManaged()
            ->where('access_type', Test::ACCESS_FREE)
            ->where(fn ($q) => $q
                ->where(fn ($w) => $w->where('scope_key', 'like', self::LEGACY_SCOPE_PREFIX.'%')->whereNull('class_id')->whereNull('entrance_exam_id')->where('status', Test::STATUS_PUBLISHED))
                ->orWhere(fn ($w) => $w->where('scope_key', 'like', 'free:%')->where('scope_key', 'not like', '%:subject:%')))
            ->withCount('attempts')
            ->get();

        return DB::transaction(function () use ($old) {
            foreach ($old as $test) {
                if ($test->attempts_count > 0) {
                    $test->update(['status' => Test::STATUS_UNPUBLISHED, 'scope_key' => "retired:{$test->scope_key}"]);
                } else {
                    TestQuestion::query()->where('test_id', $test->id)->delete();
                    $test->plans()->detach();
                    $test->delete();
                }
            }

            return $old->count();
        });
    }
}
