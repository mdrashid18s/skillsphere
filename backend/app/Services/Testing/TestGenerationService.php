<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\StudentAnswer;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class TestGenerationService
{
    public function __construct(private readonly TestRules $rules) {}

    /**
     * Find or create the Test row for a validated selection. The current test rules are part of
     * the lookup key, so changing the rules creates a new Test row and never alters old attempts.
     *
     * Modes a student can start (no subtopics anywhere for students):
     *  - topic: one whole topic (scope_key "t:<topic>"): the topic first, then the rest of the subject.
     *  - practice: the whole subject (scope = every internal group of its topics), spread evenly.
     * (mock, pattern, paper and single-subtopic rows remain for tests already taken.)
     * Every test row keeps an internal subtopic for the adaptive engine: the first of the topic / scope.
     */
    public function resolveTest(array $sel): Test
    {
        $mode = in_array($sel['mode'] ?? null, Test::STARTABLE, true) ? $sel['mode'] : Test::MODE_TOPIC;
        $isClass = $sel['category'] === Category::CLASS_WISE;
        $scope = null;
        $year = $mode === Test::MODE_PYQ && ! empty($sel['year']) ? (int) $sel['year'] : null;
        // A practice test is taken at a level (only questions of that difficulty).
        $level = $mode === Test::MODE_PRACTICE ? ($sel['level'] ?? Test::LEVEL_EASY) : null;

        if ($mode === Test::MODE_PRACTICE) {
            $scope = collect($sel['subtopic_ids'] ?? [])->map(fn ($id) => (int) $id)->unique()->sort()->values()->all();
            $subtopic = Subtopic::query()->with('topic.subject')->whereIn('id', $scope)->orderBy('topic_id')->orderBy('id')->firstOrFail();
            $scopeKey = 'p:'.sha1(implode(',', $scope)).':'.$level;
        } elseif ($mode === Test::MODE_PYQ) {
            // One subject's paper of one year (PYQs never mix subjects).
            $subjectId = (int) $sel['subject_id'];
            $subtopic = $this->anchorOfPyqSubject($subjectId, $year);
            $scopeKey = 'pyq:'.$subjectId.':'.($year ?? 'all');
        } else {
            $subtopic = $this->anchorOfTopic((int) $sel['topic_id']);
            $scopeKey = 't:'.$subtopic->topic_id;
        }

        $test = Test::query()->firstOrCreate(
            [
                'category_id' => Category::idFor($sel['category']),
                'class_id' => $isClass ? (int) $sel['class_id'] : null,
                'board_id' => $isClass ? (int) $sel['board_id'] : null,
                'entrance_exam_id' => $isClass ? null : (int) $sel['exam_id'],
                'subtopic_id' => $subtopic->id,
                'mode' => $mode,
                'level' => $level,
                'pyq_year' => $year,
                'paper_set' => null,
                'scope_key' => $scopeKey,
            ] + $this->rulesFor($mode, $subtopic->topic->subject, $isClass ? (int) $sel['class_id'] : null, $isClass ? null : (int) $sel['exam_id'], $scope, $year, $level),
            [
                'subject_id' => $subtopic->topic->subject_id,
                'topic_id' => $subtopic->topic_id,
                'scope' => $scope,
                'title' => '', // filled below
            ],
        );

        // Reload so every attribute has its database type (ids compared strictly later).
        // Titles: "Class 12 · Physics · Kinematics" (topic), "… · Practice test · Full subject", or "… · PYQ (2024)".
        return tap($test->fresh(), function (Test $t) use ($subtopic, $mode, $year, $level) {
            if ($t->title === '') {
                $t->load('schoolClass', 'entranceExam');
                $head = $t->schoolClass?->name ?? $t->entranceExam?->short_name;
                $tail = match ($mode) {
                    Test::MODE_PRACTICE => 'Practice test · '.ucfirst((string) $level),
                    Test::MODE_PYQ => $year ? "PYQ ({$year})" : 'PYQ (All Years)',
                    default => $subtopic->topic->name,
                };
                $t->update(['title' => "{$head} · {$subtopic->topic->subject->name} · {$tail}"]);
            }
        });
    }

    /**
     * Length of a subject's PYQ paper: the exam's pattern for that subject (config/pyq.php), or for a
     * class subject the class's test length (admin Test settings).
     *
     * @return array{questions: int, minutes: int}
     */
    public function pyqPaper(Subject $subject): array
    {
        [$classId, $examId] = $this->rules->courseOf($subject);
        if ($examId) {
            $papers = (array) (config('pyq.exams')[EntranceExam::query()->whereKey($examId)->value('slug')] ?? []);
            $paper = $papers[$subject->name] ?? $papers['default'] ?? null;
            if ($paper) {
                return ['questions' => max(1, (int) $paper['questions']), 'minutes' => max(1, (int) $paper['minutes'])];
            }
        }
        $rules = $this->rules->get($classId, $examId);

        return ['questions' => max(1, (int) $rules['total_questions']), 'minutes' => max(1, (int) $rules['duration_minutes'])];
    }

    /** The first subtopic of a subject that has PYQ questions (PYQ test rows are anchored to it). */
    private function anchorOfPyqSubject(int $subjectId, ?int $year): Subtopic
    {
        $id = Question::query()->where('subject_id', $subjectId)->where('status', 'active')
            ->where('source', Question::SOURCE_PYQ)
            ->when($year, fn ($q) => $q->where('year', $year))
            ->orderBy('topic_id')->orderBy('subtopic_id')->value('subtopic_id')
            ?? Subtopic::query()->whereHas('topic', fn ($q) => $q->where('subject_id', $subjectId))->orderBy('id')->value('id');
        if (! $id) {
            throw new ApiException(422, 'No Previous Year Questions are available for this subject yet.', 'insufficient_questions');
        }

        return Subtopic::query()->with('topic.subject')->findOrFail($id);
    }

    /** The first subtopic of a topic with questions (a whole-topic test row is anchored to it). */
    private function anchorOfTopic(int $topicId): Subtopic
    {
        $id = Question::query()->where('topic_id', $topicId)->where('status', 'active')->orderBy('subtopic_id')->value('subtopic_id')
            ?? Subtopic::query()->where('topic_id', $topicId)->orderBy('sort_order')->orderBy('id')->value('id');
        if (! $id) {
            throw new ApiException(422, 'This topic has no questions yet.', 'insufficient_questions');
        }

        return Subtopic::query()->with('topic.subject')->findOrFail($id);
    }

    /**
     * Question count, duration and marking for a mode. A mock test is longer; an exam-pattern or
     * practice paper is as long as the normal test, or shorter when fewer questions exist (time scales with it).
     *
     * A practice test takes its length from the practice settings, shorter when the picked subtopics
     * hold fewer questions (the time scales with it).
     *
     * @param  list<int>|null  $scope  practice test: the picked subtopic ids
     * @param  string|null  $level  practice test: easy | medium | hard
     * @return array{total_questions: int, duration_minutes: int, marks_per_question: int, negative_marks: int}
     */
    public function rulesFor(string $mode, Subject $subject, ?int $classId = null, ?int $examId = null, ?array $scope = null, ?int $year = null, ?string $level = null): array
    {
        if ($classId === null && $examId === null) {
            [$classId, $examId] = $this->rules->courseOf($subject);
        }
        $rules = $this->rules->get($classId, $examId);
        $modes = $this->rules->modes($classId, $examId);
        if ($mode === Test::MODE_PRACTICE) {
            $available = $this->pool($subject, $mode, $scope, null, $level)
                ->when($classId, fn ($q) => $q->where('class_id', $classId), fn ($q) => $q->where('entrance_exam_id', $examId))
                ->count();
            $want = max(1, $modes['practice_questions']);
            $total = min($want, $available);
            if ($total < self::minPaperQuestions()) {
                throw new ApiException(422, 'Not enough questions in this subject yet. Try a topic test for now.', 'insufficient_questions');
            }

            return ['total_questions' => $total, 'duration_minutes' => max(5, (int) ceil($modes['practice_minutes'] * $total / $want))] + $rules;
        }
        if ($mode === Test::MODE_PYQ) {
            // The whole paper of that year (the exam's length for the subject); shorter only if fewer exist.
            $paper = $this->pyqPaper($subject);
            $available = $this->pool($subject, $mode, null, $year)
                ->when($classId, fn ($q) => $q->where('class_id', $classId), fn ($q) => $q->where('entrance_exam_id', $examId))
                ->count();
            $total = min($paper['questions'], $available);
            if ($total < self::minPaperQuestions()) {
                throw new ApiException(422, 'Not enough Previous Year Questions are available for this selection yet.', 'insufficient_questions');
            }

            return ['total_questions' => $total, 'duration_minutes' => max(5, (int) ceil($paper['minutes'] * $total / $paper['questions']))] + $rules;
        }
        if ($mode === Test::MODE_MOCK) {
            return ['total_questions' => $modes['mock_questions'], 'duration_minutes' => $modes['mock_minutes']] + $rules;
        }
        if (in_array($mode, [Test::MODE_PATTERN, Test::MODE_PAPER], true)) {
            $available = $this->pool($subject, $mode)->count();
            $total = min($rules['total_questions'], $available);
            if ($total < self::minPaperQuestions()) {
                $what = match ($mode) {
                    Test::MODE_PATTERN => 'exam-pattern questions',
                    default => 'questions for a practice paper',
                };
                throw new ApiException(422, "Not enough {$what} are available for this subject yet.", 'insufficient_questions');
            }

            return ['total_questions' => $total, 'duration_minutes' => max(5, (int) ceil($rules['duration_minutes'] * $total / max(1, $rules['total_questions'])))] + $rules;
        }

        return $rules;
    }

    /**
     * The test types for a subject, with their length (set by the super admin) and PYQ counts/years.
     *
     * @return array{topic: array{questions: int, minutes: int}, practice: array{available: bool, questions: int, minutes: int, topics: int, levels: array<string, array{available: bool, questions: int, minutes: int}>}, pyq: array{available: bool, questions: int, minutes: int, years: list<array{year: int, questions: int}>}}
     */
    public function modesFor(Subject $subject): array
    {
        $course = $this->rules->courseOf($subject);
        $rules = $this->rules->get(...$course);
        $modes = $this->rules->modes(...$course);
        $min = self::minPaperQuestions();

        $pyqPool = $this->pool($subject, Test::MODE_PYQ);
        $pyqTotal = (clone $pyqPool)->count();
        $paper = $this->pyqPaper($subject);
        $pyqQuestions = $pyqTotal > 0 ? min($paper['questions'], $pyqTotal) : 0;
        $pyqMinutes = $pyqQuestions > 0 ? max(5, (int) ceil($paper['minutes'] * $pyqQuestions / $paper['questions'])) : $paper['minutes'];
        $years = (clone $pyqPool)->whereNotNull('year')
            ->selectRaw('year, COUNT(*) AS n')
            ->groupBy('year')
            ->orderByDesc('year')
            ->get()
            ->filter(fn ($r) => (int) $r->n >= $min)
            ->map(fn ($r) => ['year' => (int) $r->year, 'questions' => (int) $r->n])
            ->values()
            ->all();

        // Practice levels: each uses only questions of its difficulty (shorter if fewer exist).
        $byDifficulty = $this->pool($subject, Test::MODE_TOPIC)->selectRaw('difficulty, COUNT(*) AS n')->groupBy('difficulty')->pluck('n', 'difficulty');
        $want = max(1, $modes['practice_questions']);
        $levels = [];
        foreach (Test::LEVELS as $level) {
            $n = min($want, (int) ($byDifficulty[$level] ?? 0));
            $levels[$level] = [
                'available' => $n >= $min,
                'questions' => $n,
                'minutes' => max(5, (int) ceil($modes['practice_minutes'] * max(1, $n) / $want)),
            ];
        }

        return [
            'topic' => ['questions' => $rules['total_questions'], 'minutes' => $rules['duration_minutes']],
            'practice' => [
                'available' => $this->pool($subject, Test::MODE_TOPIC)->count() >= $min,
                'questions' => $modes['practice_questions'],
                'minutes' => $modes['practice_minutes'],
                'topics' => $subject->topics()->count(),
                'levels' => $levels,
            ],
            'pyq' => [
                'available' => $pyqTotal >= $min,
                'questions' => $pyqTotal,
                'testQuestions' => $pyqQuestions ?: $rules['total_questions'],
                'minutes' => $pyqMinutes,
                'years' => $years,
            ],
        ];
    }

    /**
     * Select the paper:
     *  1. Target counts per difficulty from the adaptive mix.
     *  2. topic mode: prefer the chosen subtopic, then sibling subtopics, then the rest of the subject.
     *     mock / pattern: spread evenly over the subject's topics; paper: a fixed paper.
     *  3. Prefer questions this student hasn't seen in their last 5 attempts.
     *  4. Order easy → hard.
     *
     * @param  array{easy: float, medium: float, hard: float}  $mix
     * @return Collection<int, Question>
     */
    public function buildPaper(Test $test, User $user, array $mix): Collection
    {
        $total = $test->total_questions;
        $mode = $test->mode ?? Test::MODE_TOPIC;

        $candidates = $this->pool($test->subject, $mode, $test->scope, $test->pyq_year, $test->level)
            ->when($test->class_id, fn ($q) => $q->where('class_id', $test->class_id), fn ($q) => $q->where('entrance_exam_id', $test->entrance_exam_id))
            ->select(['id', 'subtopic_id', 'topic_id', 'difficulty'])
            ->get();

        if ($candidates->count() < $total) {
            throw new ApiException(422, 'Not enough questions are available for this selection yet.', 'insufficient_questions');
        }

        if ($mode === Test::MODE_PAPER) {
            return $this->fixedPaper($test, $candidates, $total);
        }
        // A year's PYQ paper is that year's real paper: the same questions, in the same order, for everyone.
        if ($mode === Test::MODE_PYQ && $test->pyq_year) {
            return $candidates->sortBy(fn (Question $q) => [$q->topic_id, $q->id])->take($total)->values();
        }

        $recent = StudentAnswer::query()
            ->whereIn('test_attempt_id', $user->attempts()->latest('id')->limit(5)->pluck('id'))
            ->pluck('question_id')->flip();

        $pool = $candidates->shuffle()->values();
        if ($mode === Test::MODE_TOPIC) {
            // Lower rank = higher priority. A whole-topic test (scope_key "t:…") has no favourite subtopic.
            $wholeTopic = $test->scope_key !== null;
            $rank = fn (Question $q) => (! $wholeTopic && $q->subtopic_id === $test->subtopic_id ? 0 : ($q->topic_id === $test->topic_id ? 1 : 2)) * 2 + (isset($recent[$q->id]) ? 1 : 0);
            $pool = $pool->sortBy($rank)->values();
        } else {
            // Round-robin: the 1st question of every topic, then the 2nd, … (unseen first), so every
            // topic of the subject gets its share.
            $key = 'topic_id';
            $turn = [];
            $pool = $pool->sortBy(fn (Question $q) => isset($recent[$q->id]) ? 1 : 0)->values()
                ->map(function (Question $q) use (&$turn, $key) {
                    $q->setAttribute('turn', $turn[$q->{$key}] = ($turn[$q->{$key}] ?? -1) + 1);

                    return $q;
                })
                ->sortBy(fn (Question $q) => [isset($recent[$q->id]) ? 1 : 0, $q->getAttribute('turn')])->values();
        }

        $targets = ['easy' => (int) round($total * $mix['easy']), 'hard' => (int) round($total * $mix['hard'])];
        $targets['medium'] = $total - $targets['easy'] - $targets['hard'];

        $chosen = collect();
        foreach ($targets as $difficulty => $n) {
            $chosen = $chosen->concat($pool->where('difficulty', $difficulty)->take($n));
        }
        if ($chosen->count() < $total) {
            $ids = $chosen->pluck('id')->flip();
            $chosen = $chosen->concat($pool->reject(fn ($q) => isset($ids[$q->id]))->take($total - $chosen->count()));
        }

        $order = ['easy' => 0, 'medium' => 1, 'hard' => 2];

        return $chosen->shuffle()->sortBy(fn ($q) => $order[$q->difficulty])->values();
    }

    /**
     * A practice paper is the same for every student and every retake: a fixed order (seeded by
     * subject and set number), spread over the subject's topics in turn, easy → hard.
     *
     * @param  Collection<int, Question>  $candidates
     * @return Collection<int, Question>
     */
    private function fixedPaper(Test $test, Collection $candidates, int $total): Collection
    {
        $byTopic = $candidates
            ->sortBy(fn (Question $q) => crc32("{$test->subject_id}:{$test->paper_set}:{$q->id}"))
            ->groupBy('topic_id')
            ->sortKeys()
            ->values()
            ->map->values();

        $chosen = collect();
        for ($i = 0; $chosen->count() < $total; $i++) {
            foreach ($byTopic as $questions) {
                if (isset($questions[$i])) {
                    $chosen->push($questions[$i]);
                    if ($chosen->count() === $total) {
                        break;
                    }
                }
            }
        }

        $order = ['easy' => 0, 'medium' => 1, 'hard' => 2];

        return $chosen->sortBy(fn (Question $q) => [$order[$q->difficulty] ?? 1, crc32("{$test->paper_set}:{$q->id}")])->values();
    }

    /** Fewest questions an exam-pattern or practice paper may have. */
    public static function minPaperQuestions(): int
    {
        return max(1, (int) config('testing.paper_min_questions', 2));
    }

    /**
     * Active questions of a subject that a mode may use: a practice test only its picked subtopics
     * (and, at a level, only that difficulty), a PYQ test only previous-year questions (optionally
     * filtered by year), an (old) exam-pattern paper only mock. Other tests never use PYQs: those are
     * copies of bank questions, so the same question could otherwise come twice in one paper.
     *
     * @param  list<int>|null  $scope
     */
    private function pool(Subject $subject, string $mode, ?array $scope = null, ?int $year = null, ?string $level = null): Builder
    {
        return Question::query()
            ->where('status', 'active')
            ->where('subject_id', $subject->id)
            ->when($mode === Test::MODE_PRACTICE, fn ($q) => $q->whereIn('subtopic_id', $scope ?? [])->when($level, fn ($w) => $w->where('difficulty', $level)))
            ->when($mode === Test::MODE_PYQ, fn ($q) => $q->where('source', Question::SOURCE_PYQ)->when($year, fn ($w) => $w->where('year', $year)))
            ->when($mode !== Test::MODE_PYQ, fn ($q) => $q->where('source', '!=', Question::SOURCE_PYQ))
            ->when($mode === Test::MODE_PATTERN, fn ($q) => $q->where('source', 'mock'));
    }
}
