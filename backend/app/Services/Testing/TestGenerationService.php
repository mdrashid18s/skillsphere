<?php

namespace App\Services\Testing;

use App\Exceptions\ApiException;
use App\Models\Category;
use App\Models\Question;
use App\Models\StudentAnswer;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\User;
use Illuminate\Support\Collection;

class TestGenerationService
{
    public function __construct(private readonly TestRules $rules) {}

    /**
     * Find or create the Test row for a validated selection. The current test rules are part of
     * the lookup key, so changing the rules creates a new Test row and never alters old attempts.
     */
    public function resolveTest(array $sel): Test
    {
        $subtopic = Subtopic::query()->with('topic.subject')->findOrFail((int) $sel['subtopic_id']);
        $isClass = $sel['category'] === Category::CLASS_WISE;

        $test = Test::query()->firstOrCreate(
            [
                'category_id' => Category::idFor($sel['category']),
                'class_id' => $isClass ? (int) $sel['class_id'] : null,
                'board_id' => $isClass ? (int) $sel['board_id'] : null,
                'entrance_exam_id' => $isClass ? null : (int) $sel['exam_id'],
                'subtopic_id' => $subtopic->id,
            ] + $this->rules->get(),
            [
                'subject_id' => $subtopic->topic->subject_id,
                'topic_id' => $subtopic->topic_id,
                'title' => '', // filled below
            ],
        );

        // Reload so every attribute has its database type (ids compared strictly later).
        return tap($test->fresh(), function (Test $t) use ($subtopic) {
            if ($t->title === '') {
                $t->load('schoolClass', 'entranceExam');
                $head = $t->schoolClass?->name ?? $t->entranceExam?->short_name;
                $t->update(['title' => "{$head} · {$subtopic->topic->subject->name} · {$subtopic->name}"]);
            }
        });
    }

    /**
     * Select the paper:
     *  1. Target counts per difficulty from the adaptive mix.
     *  2. Prefer the chosen subtopic, then sibling subtopics, then the rest of the subject.
     *  3. Prefer questions this student hasn't seen in their last 5 attempts.
     *  4. Order easy → hard.
     *
     * @param  array{easy: float, medium: float, hard: float}  $mix
     * @return Collection<int, Question>
     */
    public function buildPaper(Test $test, User $user, array $mix): Collection
    {
        $total = $test->total_questions;

        $candidates = Question::query()
            ->select(['id', 'subtopic_id', 'topic_id', 'difficulty'])
            ->where('status', 'active')
            ->where('subject_id', $test->subject_id)
            ->when($test->class_id, fn ($q) => $q->where('class_id', $test->class_id), fn ($q) => $q->where('entrance_exam_id', $test->entrance_exam_id))
            ->get();

        if ($candidates->count() < $total) {
            throw new ApiException(422, 'Not enough questions are available for this selection yet.', 'insufficient_questions');
        }

        $recent = StudentAnswer::query()
            ->whereIn('test_attempt_id', $user->attempts()->latest('id')->limit(5)->pluck('id'))
            ->pluck('question_id')->flip();

        // Lower rank = higher priority.
        $rank = fn (Question $q) => ($q->subtopic_id === $test->subtopic_id ? 0 : ($q->topic_id === $test->topic_id ? 1 : 2)) * 2 + (isset($recent[$q->id]) ? 1 : 0);

        $targets = ['easy' => (int) round($total * $mix['easy']), 'hard' => (int) round($total * $mix['hard'])];
        $targets['medium'] = $total - $targets['easy'] - $targets['hard'];

        $pool = $candidates->shuffle()->sortBy($rank)->values();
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
}
