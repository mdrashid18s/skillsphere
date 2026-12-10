<?php

namespace App\Services\Scoring;

use App\Models\Question;
use App\Models\QuestionType;
use App\Models\TestAttempt;
use App\Models\TestResult;

/** Grades a submitted attempt and persists test_results. Must run inside the submit transaction. */
class ResultCalculator
{
    public function __construct(private readonly SkillScoreService $skill, private readonly AnswerMarker $marker) {}

    public function grade(TestAttempt $attempt): TestResult
    {
        $attempt->loadMissing(['test', 'user', 'answers.question.options', 'answers.question.topic']);
        $test = $attempt->test;
        $answers = $attempt->answers;

        $snap = $attempt->test_snapshot ?? [];
        $marksPerQuestion = (int) ($snap['marks_per_question'] ?? $test->marks_per_question);
        $negativeMarks = (int) ($snap['negative_marks'] ?? $test->negative_marks);
        $durationMinutes = (int) ($snap['duration_minutes'] ?? $test->duration_minutes);

        $correct = 0;
        $partial = 0;
        $incorrect = 0;
        $score = 0;
        $topics = [];
        $diffs = ['easy' => ['correct' => 0, 'total' => 0], 'medium' => ['correct' => 0, 'total' => 0], 'hard' => ['correct' => 0, 'total' => 0]];

        foreach ($answers as $a) {
            $q = $a->question;
            // Single correct: right / wrong. Multiple correct: marked by the type's scheme (partly right can earn marks).
            $type = $q->questionType();
            $mark = $this->marker->mark($a->selected_label, $q->correctLabels(), $type->isMultiple() ? $type->marking_scheme : QuestionType::SCHEME_STANDARD, $marksPerQuestion, $negativeMarks);
            $isCorrect = $mark['isCorrect'];
            $score += $mark['score'];
            $a->forceFill(['is_correct' => $isCorrect, 'score' => $isCorrect === null ? null : $mark['score']])->save();
            if ($mark['result'] === AnswerMarker::RESULT_PARTIAL) {
                $partial++;
            }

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

        // "incorrect" counts every answer that isn't fully right (partly right ones too, also in topics and
        // accuracy); `partial` says how many of those were partly right and earned some marks.
        $attempted = $correct + $incorrect;
        $timeTaken = min($durationMinutes * 60, (int) $attempt->started_at->diffInSeconds($attempt->submitted_at, true));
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
            'score' => $score,
            'max_score' => $answers->count() * $marksPerQuestion,
            'correct' => $correct,
            'incorrect' => $incorrect,
            'partial' => $partial,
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
