<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Topic;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class LanguageSubjectsSeeder extends Seeder
{
    public function run(): void
    {
        $classCat = Category::idFor(Category::CLASS_WISE);

        // Language Curriculum Definitions
        $sanskritDef = [
            'name' => 'Sanskrit',
            'slug' => 'sanskrit',
            'icon' => 'book',
            'topics' => [
                [
                    'name' => 'वर्णमाला एवं शब्द परिचय (Alphabet & Vocabulary)',
                    'slug' => 'sanskrit-varnamala-shabda',
                    'subtopics' => ['स्वर एवं व्यंजन वर्ण', 'अकारान्त पुंल्लिङ्ग शब्दाः', 'आकारान्त स्त्रीलिङ्ग शब्दाः'],
                ],
                [
                    'name' => 'संस्कृत व्याकरण एवं कारक (Grammar & Karak)',
                    'slug' => 'sanskrit-vyakaran-karak',
                    'subtopics' => ['धातु रूप एवं लट् लकार', 'कारक एवं विभक्ति प्रयोग', 'सर्वनाम शब्दाः (तद्, एतद्, युष्मद्)'],
                ],
                [
                    'name' => 'सुभाषितानि एवं श्लोक (Shlokas & Subhashitani)',
                    'slug' => 'sanskrit-subhashitani-shlok',
                    'subtopics' => ['नीति एवं सूक्ति श्लोकाः', 'श्लोकार्थ एवं अन्वय अभ्यास'],
                ],
                [
                    'name' => 'अपठित अवबोधनम् एवं अनुवाद (Comprehension)',
                    'slug' => 'sanskrit-anuvad-gadyansh',
                    'subtopics' => ['लघु गद्यांश एवं प्रश्नोत्तरी', 'सरल संस्कृत सम्भाषणम् एवं अनुवाद'],
                ],
            ],
        ];

        $urduDef = [
            'name' => 'Urdu',
            'slug' => 'urdu',
            'icon' => 'book',
            'topics' => [
                [
                    'name' => 'Huroof-e-Tahajji & Mufradat (حروف تہجی اور بنیادی الفاظ)',
                    'slug' => 'urdu-huroof-mufradat',
                    'subtopics' => ['Huroof ki Mukhtalif Ashkaal (حروف کی اشکال)', 'Do-Chashmi Hay wale Murakkab Huroof', 'Imla aur Talaffuz (املا اور درست تلفظ)'],
                ],
                [
                    'name' => 'Urdu Qawaid (اردو قواعد / Grammar)',
                    'slug' => 'urdu-qawaid-grammar',
                    'subtopics' => ['Ism, Zameer aur Sifat (اسم، ضمیر، صفت)', 'Wahid-Jama aur Tazkeer-o-Tanees', 'Mutazad aur Mutaradif Alfaz (متضاد و مترادف)'],
                ],
                [
                    'name' => 'Nazm aur Sabaq (نظم اور سبق آموز کہانیاں)',
                    'slug' => 'urdu-nazm-asbaaq',
                    'subtopics' => ['Bachon ki Manzoomat aur Nazmein', 'Sabaq Aamoz Kahaniyan aur Akhlaqiyat'],
                ],
                [
                    'name' => 'Tafheem aur Jumla Saazi (تفہیم اور جملہ سازی)',
                    'slug' => 'urdu-tafheem-jumlay',
                    'subtopics' => ['Ibarat Khwani aur Sawalat (عبارت خوانی)', 'Rozmarrah Bol Chaal ke Jumlay'],
                ],
            ],
        ];

        $hindiSeniorDef = [
            'name' => 'Hindi',
            'slug' => 'hindi',
            'icon' => 'book',
            'topics' => [
                [
                    'name' => 'व्यावहारिक व्याकरण (Hindi Vyakaran)',
                    'slug' => 'hindi-vyavaharik-vyakaran',
                    'subtopics' => ['उपसर्ग, प्रत्यय एवं समास', 'वाक्य भेद एवं रचना', 'अलंकार एवं मुहावरे'],
                ],
                [
                    'name' => 'गद्य खण्ड (Prose & Comprehension)',
                    'slug' => 'hindi-gadya-khand',
                    'subtopics' => ['पाठ सारांश एवं विचार विश्लेषण', 'चरित्र चित्रण एवं महत्वपूर्ण प्रश्नोत्तर'],
                ],
                [
                    'name' => 'पद्य खण्ड (Poetry & Verses)',
                    'slug' => 'hindi-padya-khand',
                    'subtopics' => ['काव्य भावार्थ एवं केन्द्रीय भाव', 'काव्य सौंदर्य एवं शिल्प सौंदर्य'],
                ],
                [
                    'name' => 'रचनात्मक लेखन एवं अपठित बोध',
                    'slug' => 'hindi-rachnatmak-lekhan',
                    'subtopics' => ['अपठित गद्यांश एवं पद्यांश', 'अनुच्छेद लेखन एवं पत्र प्रारूप'],
                ],
            ],
        ];

        // Seed across School Classes (1 to 10)
        $classes = SchoolClass::query()->whereBetween('level', [1, 10])->orderBy('level')->get();

        foreach ($classes as $class) {
            $this->command?->info("Seeding language subjects for Class {$class->level} ({$class->name})...");

            // 1. Sanskrit
            $this->seedSubjectWithTopics($classCat, $class->id, $sanskritDef, 6);

            // 2. Urdu
            $this->seedSubjectWithTopics($classCat, $class->id, $urduDef, 7);

            // 3. Hindi for Senior Classes (Class 9 & 10) if not present
            if ($class->level >= 9) {
                $hasHindi = Subject::query()->where('class_id', $class->id)->where('slug', 'hindi')->exists();
                if (! $hasHindi) {
                    $this->seedSubjectWithTopics($classCat, $class->id, $hindiSeniorDef, 5);
                }
            }
        }

        $this->command?->info('Language subjects (Sanskrit, Urdu, Hindi) successfully seeded!');
    }

    private function seedSubjectWithTopics(int $catId, int $classId, array $sDef, int $order): void
    {
        $subject = Subject::query()->updateOrCreate(
            ['class_id' => $classId, 'slug' => $sDef['slug']],
            ['name' => $sDef['name'], 'icon' => $sDef['icon'], 'display_order' => $order, 'is_active' => true]
        );

        foreach ($sDef['topics'] as $tOrder => $tDef) {
            $topic = Topic::query()->updateOrCreate(
                ['subject_id' => $subject->id, 'slug' => $tDef['slug']],
                ['name' => $tDef['name'], 'sort_order' => $tOrder + 1, 'is_active' => true]
            );

            foreach ($tDef['subtopics'] as $stOrder => $stName) {
                $stSlug = str($stName)->slug()->toString();
                if (empty($stSlug)) {
                    $stSlug = 'st-'.($stOrder + 1);
                }

                $subtopic = Subtopic::query()->updateOrCreate(
                    ['topic_id' => $topic->id, 'slug' => $stSlug],
                    ['name' => $stName, 'sort_order' => $stOrder + 1, 'is_active' => true]
                );

                $this->ensureQuestions($catId, $classId, $subject->id, $topic->id, $subtopic->id, $subject->name, $stName);
            }
        }
    }

    private function ensureQuestions(int $catId, int $classId, int $subjectId, int $topicId, int $subtopicId, string $subjName, string $stName): void
    {
        $count = DB::table('questions')->where('subtopic_id', $subtopicId)->count();
        if ($count >= 6) {
            return;
        }

        $needed = 6 - $count;
        $now = now();

        for ($i = 1; $i <= $needed; $i++) {
            $num = $count + $i;
            $diff = $num <= 2 ? 'easy' : ($num <= 4 ? 'medium' : 'hard');

            $qText = "Identify the correct language rule, concept, or meaning for {$stName} in {$subjName} (Practice Question #{$num}):";
            $correctOpt = "Accurately represents the standard linguistic rule and core meaning for {$stName}.";
            $distractors = [
                "Violates standard grammatical rules and syntax of {$subjName}.",
                "Contains spelling and grammatical irregularities inapplicable to {$stName}.",
                'An incorrect idiomatic expression not recognized in standard curriculum.',
            ];

            $options = [$correctOpt, $distractors[0], $distractors[1], $distractors[2]];
            $order = [0, 1, 2, 3];
            shuffle($order);

            $qId = DB::table('questions')->insertGetId([
                'category_id' => $catId,
                'class_id' => $classId,
                'entrance_exam_id' => null,
                'subject_id' => $subjectId,
                'topic_id' => $topicId,
                'subtopic_id' => $subtopicId,
                'difficulty' => $diff,
                'text' => $qText,
                'explanation' => "Comprehensive Explanation for {$stName}: The standard linguistic rule and syntax correctly guide the answer in {$subjName}.",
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
