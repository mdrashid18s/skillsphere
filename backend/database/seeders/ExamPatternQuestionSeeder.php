<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subtopic;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Exam-pattern questions (questions.source = mock): original questions written in the pattern of
 * the school curriculum / entrance exam. They are NOT official past papers and carry no year.
 *
 * Data: database/data/exam_pattern/*.json
 *   { "course": {"class": 3} | {"exam": "cuet"},
 *     "subjects": { "<subject name>": [ [question, [4 options], correctIndex, explanation, "e"|"m"|"h"], ... ] } }
 *
 * Safe to run again: a question already in the subject (same text) is skipped.
 * Questions are spread over the subject's subtopics in turn, and the correct option's label is
 * rotated so it is not always A.
 */
class ExamPatternQuestionSeeder extends Seeder
{
    private const DIFFICULTY = ['e' => 'easy', 'm' => 'medium', 'h' => 'hard'];

    public function run(): void
    {
        $files = glob(database_path('data/exam_pattern/*.json')) ?: [];
        $added = 0;
        $skipped = [];

        foreach ($files as $file) {
            $data = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
            $course = $data['course'];
            $isClass = isset($course['class']);
            $owner = $isClass
                ? SchoolClass::query()->where('level', (int) $course['class'])->first()
                : EntranceExam::query()->where('slug', $course['exam'])->first();
            if (! $owner) {
                $skipped[] = basename($file).': course not found';

                continue;
            }

            foreach ($data['subjects'] as $subjectName => $questions) {
                $subject = Subject::query()->where($isClass ? 'class_id' : 'entrance_exam_id', $owner->id)->where('name', $subjectName)->first()
                    ?? Subject::query()->where($isClass ? 'class_id' : 'entrance_exam_id', $owner->id)->where('name', 'like', "%{$subjectName}%")->first();
                if (! $subject) {
                    $skipped[] = basename($file).": subject {$subjectName} not found";

                    continue;
                }
                $subtopics = Subtopic::query()->whereHas('topic', fn ($q) => $q->where('subject_id', $subject->id))->with('topic:id,subject_id')->orderBy('topic_id')->orderBy('id')->get();
                if ($subtopics->isEmpty()) {
                    $skipped[] = basename($file).": {$subjectName} has no subtopics";

                    continue;
                }

                foreach (array_values($questions) as $i => [$text, $options, $correct, $explanation, $level]) {
                    if (DB::table('questions')->where('subject_id', $subject->id)->where('text', $text)->exists()) {
                        continue;
                    }
                    $sub = $subtopics[$i % $subtopics->count()];
                    $now = now();
                    $id = DB::table('questions')->insertGetId([
                        'category_id' => Category::idFor($isClass ? Category::CLASS_WISE : Category::ENTRANCE),
                        'class_id' => $isClass ? $owner->id : null,
                        'entrance_exam_id' => $isClass ? null : $owner->id,
                        'subject_id' => $subject->id,
                        'topic_id' => $sub->topic_id,
                        'subtopic_id' => $sub->id,
                        'difficulty' => self::DIFFICULTY[$level] ?? 'medium',
                        'text' => $text,
                        'explanation' => $explanation,
                        'marks' => 4,
                        'source' => 'mock',
                        'status' => 'active',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);

                    // Rotate the options so the correct one lands on a different label from question to question.
                    $shift = ($id + $i) % 4;
                    $labels = ['A', 'B', 'C', 'D'];
                    $rows = [];
                    foreach ($labels as $pos => $label) {
                        $from = ($pos + $shift) % 4;
                        $rows[] = ['question_id' => $id, 'label' => $label, 'text' => (string) $options[$from], 'is_correct' => $from === (int) $correct];
                    }
                    DB::table('question_options')->insert($rows);
                    $added++;
                }
            }
        }

        $this->command?->info("Exam-pattern questions added: {$added}");
        foreach ($skipped as $s) {
            $this->command?->warn("Skipped {$s}");
        }
    }
}
