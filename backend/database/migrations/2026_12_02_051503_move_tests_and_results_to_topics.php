<?php

use App\Models\Test;
use App\Models\Topic;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Subtopics are no longer shown anywhere (tests are per topic). Existing data is brought in line:
 *  - every topic gets its hidden internal group (so questions can be added to it);
 *  - topic-test titles name the topic, not a subtopic or "All subtopics";
 *  - each result's breakdown is rebuilt per topic (strengths and "improve" lists too).
 * Nothing is deleted; the subtopic rows stay as internal groups.
 */
return new class extends Migration
{
    public function up(): void
    {
        Topic::query()->each(fn (Topic $t) => $t->defaultSubtopic());

        // Topic-test titles: "Class 12 · Physics · Kinematics".
        DB::table('tests')
            ->join('subjects', 'subjects.id', '=', 'tests.subject_id')
            ->join('topics', 'topics.id', '=', 'tests.topic_id')
            ->leftJoin('classes', 'classes.id', '=', 'tests.class_id')
            ->leftJoin('entrance_exams', 'entrance_exams.id', '=', 'tests.entrance_exam_id')
            ->where(fn ($q) => $q->where('tests.mode', Test::MODE_TOPIC)->orWhereNull('tests.mode'))
            ->select('tests.id', 'subjects.name AS subject', 'topics.name AS topic', 'classes.name AS class_name', 'entrance_exams.short_name AS exam_name')
            ->orderBy('tests.id')
            ->each(fn ($t) => DB::table('tests')->where('id', $t->id)->update(['title' => ($t->class_name ?? $t->exam_name)." · {$t->subject} · {$t->topic}"]));

        // Result breakdowns per topic, from the stored answers.
        DB::table('test_results')->select('id', 'test_attempt_id')->orderBy('id')->each(function ($r) {
            $answers = DB::table('student_answers')
                ->join('questions', 'questions.id', '=', 'student_answers.question_id')
                ->join('topics', 'topics.id', '=', 'questions.topic_id')
                ->where('student_answers.test_attempt_id', $r->test_attempt_id)
                ->get(['topics.name AS topic', 'student_answers.is_correct']);
            if ($answers->isEmpty()) {
                return;
            }
            $topics = $answers->groupBy('topic')->map(function ($rows, $name) {
                $correct = $rows->where('is_correct', 1)->count();
                $incorrect = $rows->filter(fn ($a) => $a->is_correct !== null && (int) $a->is_correct === 0)->count();
                $attempted = $correct + $incorrect;

                return ['topic' => $name, 'correct' => $correct, 'incorrect' => $incorrect, 'unattempted' => $rows->count() - $attempted, 'accuracy' => $attempted ? (int) round($correct / $attempted * 100) : 0];
            })->sortByDesc(fn ($t) => $t['correct'] + $t['incorrect'] + $t['unattempted'])->values();

            // Same rules as ResultCalculator.
            $strengths = $topics->filter(fn ($t) => $t['correct'] + $t['incorrect'] >= 3 && $t['accuracy'] >= 70)->pluck('topic')->take(4)->values();
            $improvements = $topics->filter(fn ($t) => ($t['correct'] + $t['incorrect'] >= 3 && $t['accuracy'] < 55) || $t['unattempted'] >= 4)
                ->pluck('topic')->diff($strengths)->take(4)->values();

            DB::table('test_results')->where('id', $r->id)->update([
                'topic_performance' => json_encode($topics->all()),
                'strengths' => json_encode($strengths->all()),
                'improvements' => json_encode($improvements->all()),
            ]);
        });
    }

    public function down(): void
    {
        // Titles and breakdowns are regenerated data; nothing to undo.
    }
};
