<?php

namespace App\Services\Scoring;

use App\Models\Question;
use App\Models\TestAttempt;
use App\Models\TestResult;

/** Grades a submitted attempt and persists test_results. Must run inside the submit transaction. */
class ResultCalculator
{
    public function __construct(private readonly SkillScoreService $skill) {}

    public function grade(TestAttempt $attempt): TestResult
    {
        $attempt->loadMissing(['test', 'user', 'answers.question.options', 'answers.question.topic']);
        $test = $attempt->test;
        $answers = $attempt->answers;

        $correct = 0;
        $incorrect = 0;
        $topics = [];
        $diffs = ['easy' => ['correct' => 0, 'total' => 0], 'medium' => ['correct' => 0, 'total' => 0], 'hard' => ['correct' => 0, 'total' => 0]];

        foreach ($answers as $a) {
            $q = $a->question;
            $isCorrect = $a->selected_label === null ? null : $a->selected_label === $q->correctLabel();
            $a->forceFill(['is_correct' => $isCorrect])->save();

            // Results are broken down by topic (subtopics are not shown anywhere).
            $name = $q->topic->name;
            $topics[$name] ??= ['topic' => $name, 'correct' => 0, 'incorrect' => 0, 'unattempted' => 0, 'accuracy' => 0];
            $diffs[$q->difficulty]['total']++;

            if ($isCorrect === null) {
                $topics[$name]['unattempted']++;
            } elseif ($isCorrect) {
                $correct++;
                $topics[$name]['correct']++;
                $diffs[$q->difficulty]['correct']++;
            } else {
                $incorrect++;
                $topics[$name]['incorrect']++;
            }

            if ($isCorrect !== null) {
                Question::query()->whereKey($q->id)->update([
                    'attempts_count' => $q->attempts_count + 1,
                    'correct_count' => $q->correct_count + ($isCorrect ? 1 : 0),
                ]);
            }
        }

        $topicPerformance = collect($topics)->map(function ($t) {
            $att = $t['correct'] + $t['incorrect'];
            $t['accuracy'] = $att ? (int) round($t['correct'] / $att * 100) : 0;

            return $t;
        })->sortByDesc(fn ($t) => $t['correct'] + $t['incorrect'] + $t['unattempted'])->values();

        $progression = $answers->chunk(10)->values()->map(function ($chunk, $i) {
            $att = $chunk->whereNotNull('selected_label');
            $from = $i * 10 + 1;

            return ['label' => "Q{$from}–".($from + $chunk->count() - 1), 'accuracy' => $att->count() ? (int) round($att->where('is_correct', true)->count() / $att->count() * 100) : 0];
        })->all();

        $attempted = $correct + $incorrect;
        $timeTaken = min($test->duration_minutes * 60, (int) $attempt->started_at->diffInSeconds($attempt->submitted_at, true));
        $components = $this->skill->components($answers, $timeTaken, $this->skill->previousAccuracies($attempt->user, $attempt->id));
        ['overall' => $overall, 'delta' => $delta] = $this->skill->applyToOverall($attempt->user, $components['testSkill']);
        $this->skill->updateMastery($attempt->user, $answers, $test->subject_id, $components['testSkill']);

        $eligible = $topicPerformance->filter(fn ($t) => $t['correct'] + $t['incorrect'] >= 3);
        $strengths = $eligible->where('accuracy', '>=', 70)->pluck('topic')->take(4)->values();
        $improvements = $topicPerformance
            ->filter(fn ($t) => ($t['correct'] + $t['incorrect'] >= 3 && $t['accuracy'] < 55) || $t['unattempted'] >= 4)
            ->pluck('topic')->diff($strengths)->take(4)->values();

        return TestResult::query()->create([
            'test_attempt_id' => $attempt->id,
            'user_id' => $attempt->user_id,
            'score' => $correct * $test->marks_per_question - $incorrect * $test->negative_marks,
            'max_score' => $answers->count() * $test->marks_per_question,
            'correct' => $correct,
            'incorrect' => $incorrect,
            'unattempted' => $answers->count() - $attempted,
            'accuracy' => $attempted ? round($correct / $attempted * 100, 1) : 0,
            'time_taken_seconds' => $timeTaken,
            'test_skill_score' => $components['testSkill'],
            'overall_skill_score' => $overall,
            'skill_score_delta' => $delta,
            'components' => $components,
            'topic_performance' => $topicPerformance->all(),
            'difficulty_performance' => collect($diffs)->map(fn ($v, $k) => ['difficulty' => $k] + $v)->values()->all(),
            'progression' => $progression,
            'strengths' => $strengths->all(),
            'improvements' => $improvements->all(),
        ]);
    }
}
