<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Models\Category;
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
     * Modes:
     *  - topic: the chosen subtopic first, then its topic, then the rest of the subject
     *  - mock:  a full-length paper spread over every topic of the subject
     *  - pyq:   previous-year questions of the subject (optionally one year)
     * A mock / PYQ test is anchored to the subject's first subtopic, because every test row
     * keeps a subtopic for the adaptive engine; the paper itself covers the whole subject.
     */
    public function resolveTest(array $sel): Test
    {
        $mode = $sel['mode'] ?? Test::MODE_TOPIC;
        $isClass = $sel['category'] === Category::CLASS_WISE;
        $subtopic = $mode === Test::MODE_TOPIC
            ? Subtopic::query()->with('topic.subject')->findOrFail((int) $sel['subtopic_id'])
            : $this->anchorSubtopic((int) $sel['subject_id']);
        $year = $mode === Test::MODE_PYQ && ! empty($sel['year']) ? (int) $sel['year'] : null;

        $test = Test::query()->firstOrCreate(
            [
                'category_id' => Category::idFor($sel['category']),
                'class_id' => $isClass ? (int) $sel['class_id'] : null,
                'board_id' => $isClass ? (int) $sel['board_id'] : null,
                'entrance_exam_id' => $isClass ? null : (int) $sel['exam_id'],
                'subtopic_id' => $subtopic->id,
                'mode' => $mode,
                'pyq_year' => $year,
            ] + $this->rulesFor($mode, $subtopic->topic->subject, $year),
            [
                'subject_id' => $subtopic->topic->subject_id,
                'topic_id' => $subtopic->topic_id,
                'title' => '', // filled below
            ],
        );

        // Reload so every attribute has its database type (ids compared strictly later).
        return tap($test->fresh(), function (Test $t) use ($subtopic, $mode, $year) {
            if ($t->title === '') {
                $t->load('schoolClass', 'entranceExam');
                $head = $t->schoolClass?->name ?? $t->entranceExam?->short_name;
                $tail = match ($mode) {
                    Test::MODE_MOCK => 'Full mock test',
                    Test::MODE_PYQ => $year ? "Previous year questions {$year}" : 'Previous year questions',
                    default => $subtopic->name,
                };
                $t->update(['title' => "{$head} · {$subtopic->topic->subject->name} · {$tail}"]);
            }
        });
    }

    /**
     * Question count, duration and marking for a mode. A mock test is longer; a PYQ paper is as
     * long as the normal test, or shorter when fewer previous-year questions exist (time scales with it).
     *
     * @return array{total_questions: int, duration_minutes: int, marks_per_question: int, negative_marks: int}
     */
    public function rulesFor(string $mode, Subject $subject, ?int $year = null): array
    {
        $rules = $this->rules->get();
        if ($mode === Test::MODE_MOCK) {
            return ['total_questions' => (int) config('testing.mock_questions'), 'duration_minutes' => (int) config('testing.mock_minutes')] + $rules;
        }
        if ($mode === Test::MODE_PYQ) {
            $available = $this->pool($subject, Test::MODE_PYQ, $year)->count();
            $total = min($rules['total_questions'], $available);
            if ($total < (int) config('testing.pyq_min_questions')) {
                throw new ApiException(422, 'Not enough previous year questions are available for this subject yet.', 'insufficient_questions');
            }

            return ['total_questions' => $total, 'duration_minutes' => max(5, (int) ceil($rules['duration_minutes'] * $total / max(1, $rules['total_questions'])))] + $rules;
        }

        return $rules;
    }

    /**
     * What the student can pick for a subject besides a topic test.
     *
     * @return array{mock: array{available: bool, questions: int, minutes: int, topics: int}, pyq: array{available: bool, questions: int, years: array<int, array{year: int, questions: int}>}}
     */
    public function modesFor(Subject $subject): array
    {
        $mockQuestions = (int) config('testing.mock_questions');
        $pyq = $this->pool($subject, Test::MODE_PYQ)->whereNotNull('year')->selectRaw('year, COUNT(*) AS n')->groupBy('year')->orderByDesc('year')->get();
        $pyqTotal = $this->pool($subject, Test::MODE_PYQ)->count();
        $min = (int) config('testing.pyq_min_questions');

        return [
            'mock' => [
                'available' => $this->pool($subject, Test::MODE_MOCK)->count() >= $mockQuestions,
                'questions' => $mockQuestions,
                'minutes' => (int) config('testing.mock_minutes'),
                'topics' => $subject->topics()->count(),
            ],
            'pyq' => [
                'available' => $pyqTotal >= $min,
                'questions' => $pyqTotal,
                'years' => $pyq->filter(fn ($r) => (int) $r->n >= $min)->map(fn ($r) => ['year' => (int) $r->year, 'questions' => (int) $r->n])->values()->all(),
            ],
        ];
    }

    /**
     * Select the paper:
     *  1. Target counts per difficulty from the adaptive mix.
     *  2. topic mode: prefer the chosen subtopic, then sibling subtopics, then the rest of the subject.
     *     mock / pyq: spread evenly over the subject's topics.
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

        $candidates = $this->pool($test->subject, $mode, $test->pyq_year)
            ->when($test->class_id, fn ($q) => $q->where('class_id', $test->class_id), fn ($q) => $q->where('entrance_exam_id', $test->entrance_exam_id))
            ->select(['id', 'subtopic_id', 'topic_id', 'difficulty'])
            ->get();

        if ($candidates->count() < $total) {
            throw new ApiException(422, 'Not enough questions are available for this selection yet.', 'insufficient_questions');
        }

        $recent = StudentAnswer::query()
            ->whereIn('test_attempt_id', $user->attempts()->latest('id')->limit(5)->pluck('id'))
            ->pluck('question_id')->flip();

        $pool = $candidates->shuffle()->values();
        if ($mode === Test::MODE_TOPIC) {
            // Lower rank = higher priority.
            $rank = fn (Question $q) => ($q->subtopic_id === $test->subtopic_id ? 0 : ($q->topic_id === $test->topic_id ? 1 : 2)) * 2 + (isset($recent[$q->id]) ? 1 : 0);
            $pool = $pool->sortBy($rank)->values();
        } else {
            // Round-robin over topics: the 1st question of every topic, then the 2nd, … (unseen first).
            $turn = [];
            $pool = $pool->sortBy(fn (Question $q) => isset($recent[$q->id]) ? 1 : 0)->values()
                ->map(function (Question $q) use (&$turn) {
                    $q->setAttribute('turn', $turn[$q->topic_id] = ($turn[$q->topic_id] ?? -1) + 1);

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

    /** Active questions of a subject that a mode may use. */
    private function pool(Subject $subject, string $mode, ?int $year = null): Builder
    {
        return Question::query()
            ->where('status', 'active')
            ->where('subject_id', $subject->id)
            ->when($mode === Test::MODE_PYQ, fn ($q) => $q->where('source', 'pyq')->when($year, fn ($q) => $q->where('year', $year)));
    }

    /** The subject's first subtopic that has questions (mock / PYQ test rows are anchored to it). */
    private function anchorSubtopic(int $subjectId): Subtopic
    {
        $id = Question::query()->where('subject_id', $subjectId)->where('status', 'active')->orderBy('topic_id')->orderBy('subtopic_id')->value('subtopic_id');
        if (! $id) {
            throw new ApiException(422, 'Not enough questions are available for this selection yet.', 'insufficient_questions');
        }

        return Subtopic::query()->with('topic.subject')->findOrFail($id);
    }
}
