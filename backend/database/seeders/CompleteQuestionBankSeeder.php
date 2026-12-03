<?php

namespace Database\Seeders;

use App\Models\Category;
use Database\Seeders\TopUp\BiologyScienceGenerators;
use Database\Seeders\TopUp\ChemistryGenerators;
use Database\Seeders\TopUp\EnglishReasoningGenerators;
use Database\Seeders\TopUp\GenHelper;
use Database\Seeders\TopUp\LanguageGenerators;
use Database\Seeders\TopUp\MathGenerators;
use Database\Seeders\TopUp\PhysicsGenerators;
use Database\Seeders\TopUp\SstEvsGenerators;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Tops up every remaining subtopic across all classes (1–12) and entrance exams
 * to TARGET (50) active questions so Content Health shows 0 questions needed.
 *
 *   php artisan db:seed --class=CompleteQuestionBankSeeder
 */
class CompleteQuestionBankSeeder extends Seeder
{
    public const TARGET = 50;

    /** @var array<string, list<array{t: string, o: list<string>, e: string, d: string}>> */
    private array $pools = [];

    /** @return array<string, callable(int): ?array> */
    public function allGenerators(): array
    {
        return array_merge(
            MathGenerators::all(),
            PhysicsGenerators::all(),
            ChemistryGenerators::all(),
            BiologyScienceGenerators::all(),
            EnglishReasoningGenerators::all(),
            LanguageGenerators::all(),
            SstEvsGenerators::all(),
        );
    }

    public function run(): void
    {
        DB::disableQueryLog();

        $generators = $this->allGenerators();
        $subtopics = DB::table('subtopics')
            ->join('topics', 'topics.id', '=', 'subtopics.topic_id')
            ->join('subjects', 'subjects.id', '=', 'topics.subject_id')
            ->select('subtopics.id', 'subtopics.name AS subtopic', 'topics.id AS topic_id', 'subjects.id AS subject_id', 'subjects.name AS subject', 'subjects.class_id', 'subjects.entrance_exam_id')
            ->orderBy('subtopics.id')
            ->get();

        $activeCounts = DB::table('questions')
            ->whereNull('deleted_at')
            ->where('status', 'active')
            ->select('subtopic_id', DB::raw('COUNT(*) AS n'))
            ->groupBy('subtopic_id')
            ->pluck('n', 'subtopic_id');

        $classCat = Category::idFor(Category::CLASS_WISE);
        $examCat = Category::idFor(Category::ENTRANCE);

        $pending = [];
        $short = [];

        foreach ($subtopics as $st) {
            $have = (int) ($activeCounts[$st->id] ?? 0);
            if ($have >= self::TARGET) {
                continue;
            }
            $key = "{$st->subject}|{$st->subtopic}";
            if (! isset($generators[$key])) {
                $short[$key] = 'no generator';

                continue;
            }
            $existing = DB::table('questions')
                ->where('subtopic_id', $st->id)
                ->pluck('text')
                ->map(fn ($t) => GenHelper::norm($t))
                ->flip();

            $need = self::TARGET - $have;
            $rows = [];
            foreach ($this->pool($key, $generators[$key]) as $q) {
                if (count($rows) >= $need) {
                    break;
                }
                if (isset($existing[GenHelper::norm($q['t'])])) {
                    continue;
                }
                $rows[] = $q;
            }
            if (count($rows) < $need) {
                $short[$key] = 'short by '.($need - count($rows));
            }
            if ($rows) {
                $pending[] = [
                    'rows' => $rows,
                    'scope' => [
                        'category_id' => $st->class_id ? $classCat : $examCat,
                        'class_id' => $st->class_id,
                        'entrance_exam_id' => $st->entrance_exam_id,
                        'subject_id' => $st->subject_id,
                        'topic_id' => $st->topic_id,
                        'subtopic_id' => $st->id,
                    ],
                ];
            }
        }

        $inserted = 0;
        foreach (array_chunk($pending, 15) as $batch) {
            $inserted += DB::transaction(function () use ($batch) {
                $now = now();
                $count = 0;
                foreach ($batch as $item) {
                    $optBatch = [];
                    foreach ($item['rows'] as $q) {
                        $id = DB::table('questions')->insertGetId($item['scope'] + [
                            'difficulty' => $q['d'],
                            'text' => $q['t'],
                            'explanation' => $q['e'],
                            'marks' => 4,
                            'status' => 'active',
                            'source' => 'practice',
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                        $order = [0, 1, 2, 3];
                        shuffle($order);
                        foreach (['A', 'B', 'C', 'D'] as $i => $label) {
                            $optBatch[] = [
                                'question_id' => $id,
                                'label' => $label,
                                'text' => $q['o'][$order[$i]],
                                'is_correct' => $order[$i] === 0,
                            ];
                        }
                        $count++;
                    }
                    if ($optBatch) {
                        foreach (array_chunk($optBatch, 200) as $chunk) {
                            DB::table('question_options')->insert($chunk);
                        }
                    }
                }

                return $count;
            });
        }

        $this->command?->info("Complete question bank: inserted {$inserted} questions.");
        foreach ($short as $k => $why) {
            $this->command?->warn("  {$k}: {$why}");
        }
    }

    /** Generate up to 75 unique deterministic questions for a subject|subtopic key. */
    public function pool(string $key, callable $gen): array
    {
        if (isset($this->pools[$key])) {
            return $this->pools[$key];
        }
        mt_srand(crc32($key));
        $out = [];
        for ($i = 0; $i < 4000 && count($out) < 75; $i++) {
            $q = $gen($i);
            if ($q && ! isset($out[GenHelper::norm($q['t'])])) {
                $out[GenHelper::norm($q['t'])] = $q;
            }
        }
        mt_srand();

        return $this->pools[$key] = array_values($out);
    }
}
