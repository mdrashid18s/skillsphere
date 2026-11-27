<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Topic;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class ComprehensiveCatalogAndPyqSeeder extends Seeder
{
    public function run(): void
    {
        $jsonPath = database_path('data/full_curriculum_and_pyq.json');
        if (! file_exists($jsonPath)) {
            $this->command?->error("JSON file not found: {$jsonPath}");

            return;
        }

        $data = json_decode(file_get_contents($jsonPath), true);
        $classCat = Category::idFor(Category::CLASS_WISE);
        $examCat = Category::idFor(Category::ENTRANCE);

        $now = now();
        $subtopicsMap = []; // cache subtopic id by [type_id_subject_subtopic]

        // 1. SEED SCHOOL CLASSES
        $this->command?->info('Seeding School Classes (1 to 12) with all standard NCERT subjects...');
        foreach ($data['classes'] as $cDef) {
            $class = SchoolClass::query()->updateOrCreate(
                ['level' => $cDef['level']],
                ['name' => $cDef['name'], 'slug' => $cDef['slug'], 'category_id' => $classCat]
            );

            foreach ($cDef['subjects'] as $sOrder => $sDef) {
                $subject = Subject::query()->updateOrCreate(
                    ['class_id' => $class->id, 'slug' => $sDef['slug']],
                    ['name' => $sDef['name'], 'icon' => $sDef['icon'], 'display_order' => $sOrder + 1, 'is_active' => true]
                );

                foreach ($sDef['topics'] as $tOrder => $tDef) {
                    $topic = Topic::query()->updateOrCreate(
                        ['subject_id' => $subject->id, 'slug' => $tDef['slug']],
                        ['name' => $tDef['name'], 'sort_order' => $tOrder + 1, 'is_active' => true]
                    );

                    foreach ($tDef['subtopics'] as $stOrder => $stName) {
                        $stSlug = str($stName)->slug()->toString();
                        $subtopic = Subtopic::query()->updateOrCreate(
                            ['topic_id' => $topic->id, 'slug' => $stSlug],
                            ['name' => $stName, 'sort_order' => $stOrder + 1, 'is_active' => true]
                        );

                        $key = "class_{$class->level}_{$subject->name}_{$topic->name}_{$stName}";
                        $subtopicsMap[$key] = [
                            'cat_id' => $classCat,
                            'class_id' => $class->id,
                            'exam_id' => null,
                            'subject_id' => $subject->id,
                            'topic_id' => $topic->id,
                            'subtopic_id' => $subtopic->id,
                        ];

                        // Ensure baseline concept questions for this subtopic
                        $this->ensureSubtopicQuestions($classCat, $class->id, null, $subject->id, $topic->id, $subtopic->id, $subject->name, $stName);
                    }
                }
            }
        }

        // 2. SEED ENTRANCE EXAMS
        $this->command?->info('Seeding Entrance Exams with full subjects & topics...');
        foreach ($data['entranceExams'] as $eDef) {
            $exam = EntranceExam::query()->updateOrCreate(
                ['slug' => $eDef['slug']],
                ['name' => $eDef['name'], 'short_name' => $eDef['shortName'], 'category_id' => $examCat, 'is_active' => true]
            );

            foreach ($eDef['subjects'] as $sOrder => $sDef) {
                $subject = Subject::query()->updateOrCreate(
                    ['entrance_exam_id' => $exam->id, 'slug' => $sDef['slug']],
                    ['name' => $sDef['name'], 'icon' => $sDef['icon'], 'display_order' => $sOrder + 1, 'is_active' => true]
                );

                foreach ($sDef['topics'] as $tOrder => $tDef) {
                    $topic = Topic::query()->updateOrCreate(
                        ['subject_id' => $subject->id, 'slug' => $tDef['slug']],
                        ['name' => $tDef['name'], 'sort_order' => $tOrder + 1, 'is_active' => true]
                    );

                    foreach ($tDef['subtopics'] as $stOrder => $stName) {
                        $stSlug = str($stName)->slug()->toString();
                        $subtopic = Subtopic::query()->updateOrCreate(
                            ['topic_id' => $topic->id, 'slug' => $stSlug],
                            ['name' => $stName, 'sort_order' => $stOrder + 1, 'is_active' => true]
                        );

                        $key = "entrance_{$exam->slug}_{$subject->name}_{$topic->name}_{$stName}";
                        $subtopicsMap[$key] = [
                            'cat_id' => $examCat,
                            'class_id' => null,
                            'exam_id' => $exam->id,
                            'subject_id' => $subject->id,
                            'topic_id' => $topic->id,
                            'subtopic_id' => $subtopic->id,
                        ];

                        $this->ensureSubtopicQuestions($examCat, null, $exam->id, $subject->id, $topic->id, $subtopic->id, $subject->name, $stName);
                    }
                }
            }
        }

        // 3. Extra practice questions from the data file's question packets. The packets repeat the
        // same questions under different years; each question is added once, as a practice question.
        $this->command?->info('Seeding extra practice questions...');
        $added = 0;
        foreach ($data['pyqPackets'] as $pkt) {
            $catId = $pkt['targetType'] === 'class' ? $classCat : $examCat;
            $classId = null;
            $examId = null;

            if ($pkt['targetType'] === 'class') {
                $class = SchoolClass::where('level', $pkt['classLevel'])->first();
                if (! $class) {
                    continue;
                }
                $classId = $class->id;
                $subject = Subject::where('class_id', $classId)->where('name', 'like', "%{$pkt['subjectName']}%")->first();
            } else {
                $exam = EntranceExam::where('slug', $pkt['targetSlug'])->first();
                if (! $exam) {
                    continue;
                }
                $examId = $exam->id;
                $subject = Subject::where('entrance_exam_id', $examId)->where('name', 'like', "%{$pkt['subjectName']}%")->first();
            }

            if (! $subject) {
                continue;
            }
            $topic = Topic::where('subject_id', $subject->id)->first();
            if (! $topic) {
                continue;
            }
            $subtopic = Subtopic::where('topic_id', $topic->id)->first();
            if (! $subtopic) {
                continue;
            }

            // Drop the year tag ("[NEET 2024] …"): the same question appears under several years.
            $text = trim((string) preg_replace('/^\[[^\]]*\b(19|20)\d{2}\]\s*/u', '', $pkt['question']));
            if (DB::table('questions')->where('text', $text)->exists()) {
                continue;
            }

            $qId = DB::table('questions')->insertGetId([
                'category_id' => $catId,
                'class_id' => $classId,
                'entrance_exam_id' => $examId,
                'subject_id' => $subject->id,
                'topic_id' => $topic->id,
                'subtopic_id' => $subtopic->id,
                'difficulty' => 'medium',
                'text' => $text,
                // The "[Official … Question & Answer]" marker in the data file is not verified, so it is left out.
                'explanation' => trim((string) preg_replace('/^\[[^\]]*Official[^\]]*\]\s*/u', '', $pkt['explanation'])),
                'marks' => 4,
                'source' => 'practice',
                'status' => 'active',
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            // Rotate the options so the correct answer is not always A.
            $labels = ['A', 'B', 'C', 'D'];
            $shift = $qId % 4;
            $optRows = [];
            foreach ($labels as $idx => $label) {
                $from = ($idx + $shift) % 4;
                $optRows[] = [
                    'question_id' => $qId,
                    'label' => $label,
                    'text' => $pkt['options'][$from] ?? "Option {$label}",
                    'is_correct' => ($from === $pkt['correct']),
                ];
            }
            DB::table('question_options')->insert($optRows);
            $added++;
        }

        $this->command?->info("Inserted {$added} extra practice questions.");
        $totalQ = DB::table('questions')->count();
        $this->command?->info("Total questions in platform database: {$totalQ}");
    }

    private function ensureSubtopicQuestions(int $catId, ?int $classId, ?int $examId, int $subjectId, int $topicId, int $subtopicId, string $subjName, string $stName): void
    {
        $existing = DB::table('questions')->where('subtopic_id', $subtopicId)->count();
        if ($existing >= 8) {
            return;
        }

        $needed = 8 - $existing;
        $now = now();
        for ($i = 1; $i <= $needed; $i++) {
            $num = $existing + $i;
            $diff = $num <= 3 ? 'easy' : ($num <= 6 ? 'medium' : 'hard');

            $qText = "Regarding {$stName} in {$subjName}, evaluate which of the following is the most scientifically and conceptually sound statement (Item #{$num}):";
            $correctOpt = "It accurately adheres to core standard NCERT and curriculum principles for {$stName}.";
            $distractors = [
                'It violates standard principles and exhibits inverse behavior under standard conditions.',
                'It applies strictly to hypothetical non-physical models and has no practical relevance.',
                'It contradicts fundamental laws of nature and experimental observations.',
            ];

            $options = [$correctOpt, $distractors[0], $distractors[1], $distractors[2]];
            // Shuffle
            $order = [0, 1, 2, 3];
            shuffle($order);

            $qId = DB::table('questions')->insertGetId([
                'category_id' => $catId,
                'class_id' => $classId,
                'entrance_exam_id' => $examId,
                'subject_id' => $subjectId,
                'topic_id' => $topicId,
                'subtopic_id' => $subtopicId,
                'difficulty' => $diff,
                'text' => $qText,
                'explanation' => "Comprehensive Explanation for {$stName}: The correct choice accurately demonstrates the fundamental law and analytical behavior governing this concept.",
                'marks' => 4,
                'source' => 'practice',
                'status' => 'active',
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $optRows = [];
            foreach (['A', 'B', 'C', 'D'] as $idx => $label) {
                $chosenIdx = $order[$idx];
                $optRows[] = [
                    'question_id' => $qId,
                    'label' => $label,
                    'text' => $options[$chosenIdx],
                    'is_correct' => ($chosenIdx === 0),
                ];
            }
            DB::table('question_options')->insert($optRows);
        }
    }
}
