<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Loads the starter question bank (database/data/question-bank.json: original Physics,
 * Chemistry, Mathematics and Biology questions with explanations) for every class and
 * entrance exam that teaches each subject. Idempotent: skips subtopic+scope pairs that
 * already have questions.
 *
 *   php artisan db:seed --class=QuestionBankSeeder
 */
class QuestionBankSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('data/question-bank.json');
        if (! is_file($path)) {
            $this->command?->warn('database/data/question-bank.json not found – skipping.');

            return;
        }
        $bank = json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);

        $classCat = Category::idFor(Category::CLASS_WISE);
        $examCat = Category::idFor(Category::ENTRANCE);
        // Every class/exam owns its subjects → topics → subtopics; match the bank by name inside each owner.
        $owners = collect()
            ->concat(SchoolClass::query()->with('subjects.topics.subtopics')->get()->map(fn ($c) => ['category_id' => $classCat, 'class_id' => $c->id, 'entrance_exam_id' => null, 'subjects' => $c->subjects->keyBy('name')]))
            ->concat(EntranceExam::query()->with('subjects.topics.subtopics')->get()->map(fn ($e) => ['category_id' => $examCat, 'class_id' => null, 'entrance_exam_id' => $e->id, 'subjects' => $e->subjects->keyBy('name')]));

        $inserted = 0;
        foreach ($bank['map'] as $m) {
            $pool = $bank['pools'][$m['pool']] ?? [];
            if (! $pool) {
                continue;
            }
            foreach ($owners as $o) {
                $subject = $o['subjects'][$m['subject']] ?? null;
                $topic = $subject?->topics->firstWhere('name', $m['topic']);
                $subtopic = $topic?->subtopics->firstWhere('name', $m['subtopic']);
                if (! $subtopic) {
                    continue; // this class/exam doesn't teach it
                }
                $exists = Question::query()->where('subtopic_id', $subtopic->id)->exists();
                if ($exists) {
                    continue;
                }
                $inserted += $this->insertPool($pool, $o, $subject->id, $topic->id, $subtopic->id);
            }
        }
        $this->command?->info("Question bank: inserted {$inserted} questions.");
    }

    private function insertPool(array $pool, array $owner, int $subjectId, int $topicId, int $subtopicId): int
    {
        return DB::transaction(function () use ($pool, $owner, $subjectId, $topicId, $subtopicId) {
            $now = now();
            $n = 0;
            foreach ($pool as $q) {
                $id = DB::table('questions')->insertGetId([
                    'category_id' => $owner['category_id'],
                    'class_id' => $owner['class_id'],
                    'entrance_exam_id' => $owner['entrance_exam_id'],
                    'subject_id' => $subjectId,
                    'topic_id' => $topicId,
                    'subtopic_id' => $subtopicId,
                    'difficulty' => $q['difficulty'],
                    'text' => $q['text'],
                    'explanation' => $q['explanation'],
                    'marks' => $q['marks'] ?? 4,
                    'status' => 'active',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                // options[0] is the correct answer; store it under a random label.
                $order = [0, 1, 2, 3];
                shuffle($order);
                $rows = [];
                foreach (['A', 'B', 'C', 'D'] as $i => $label) {
                    $rows[] = ['question_id' => $id, 'label' => $label, 'text' => $q['options'][$order[$i]], 'is_correct' => $order[$i] === 0];
                }
                DB::table('question_options')->insert($rows);
                $n++;
            }

            return $n;
        });
    }
}
