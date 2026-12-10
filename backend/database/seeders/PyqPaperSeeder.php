<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\Testing\TestGenerationService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Makes every subject's Previous Year Questions a full paper per year: as many questions as the
 * exam's paper for that subject (config/pyq.php; a class subject: the class's test length).
 *
 * Papers that are short are topped up from the subject's own question bank, spread over its topics
 * (each topic in turn), with no question repeated inside a paper and, while the bank allows, none
 * repeated across years. Existing PYQs are kept. A subject with no PYQs gets the same years as the
 * other subjects of its class / exam (or config pyq.years). Running it again changes nothing.
 */
class PyqPaperSeeder extends Seeder
{
    public function run(TestGenerationService $generator): void
    {
        $activeClasses = SchoolClass::query()->where('is_active', true)->pluck('id');
        $activeExams = EntranceExam::query()->where('is_active', true)->pluck('id');
        $subjects = Subject::query()->where('is_active', true)
            ->where(fn ($q) => $q->whereIn('class_id', $activeClasses)->orWhereIn('entrance_exam_id', $activeExams))
            ->orderBy('id')->get();

        $added = 0;
        foreach ($subjects as $subject) {
            $added += $this->fill($subject, $generator->pyqPaper($subject)['questions']);
        }

        $this->command?->info("PyqPaperSeeder: {$added} questions added; every subject has a full paper per year.");
    }

    /** Top up one subject's papers to $size questions per year. Returns how many were added. */
    private function fill(Subject $subject, int $size): int
    {
        $existing = DB::table('questions')->where('subject_id', $subject->id)->where('source', Question::SOURCE_PYQ)
            ->whereNull('deleted_at')->whereNotNull('year')->get(['year', 'text']);
        $perYear = $existing->groupBy('year')->map->count();
        $years = $perYear->keys()->map(fn ($y) => (int) $y)->all() ?: $this->courseYears($subject);

        $needs = collect($years)->mapWithKeys(fn ($y) => [$y => max(0, $size - (int) ($perYear[$y] ?? 0))])->filter();
        if ($needs->isEmpty()) {
            return 0;
        }

        $bank = $this->bank($subject);
        if ($bank->isEmpty()) {
            return 0;
        }

        $usedAnywhere = $existing->pluck('text')->flip()->all();
        $usedInYear = $existing->groupBy('year')->map(fn ($rows) => $rows->pluck('text')->flip()->all())->all();
        $categoryId = Category::idFor($subject->class_id ? Category::CLASS_WISE : Category::ENTRANCE);
        $now = now();
        $pointer = 0;
        $added = 0;

        DB::transaction(function () use ($needs, $bank, $subject, $categoryId, $now, &$usedAnywhere, &$usedInYear, &$pointer, &$added) {
            foreach ($needs as $year => $need) {
                $picked = [];
                // First questions not used in any year; once the bank runs out, ones from other years.
                for ($pass = 0; $pass < 2 && count($picked) < $need; $pass++) {
                    for ($tries = 0; $tries < $bank->count() && count($picked) < $need; $tries++) {
                        $q = $bank[$pointer % $bank->count()];
                        $pointer++;
                        $fresh = ! isset($usedAnywhere[$q->text]);
                        if (($pass === 0 && ! $fresh) || isset($usedInYear[$year][$q->text]) || isset($picked[$q->text])) {
                            continue;
                        }
                        $picked[$q->text] = $q;
                    }
                }

                foreach ($picked as $q) {
                    $id = DB::table('questions')->insertGetId([
                        'category_id' => $categoryId,
                        'class_id' => $subject->class_id,
                        'entrance_exam_id' => $subject->entrance_exam_id,
                        'subject_id' => $subject->id,
                        'topic_id' => $q->topic_id,
                        'subtopic_id' => $q->subtopic_id,
                        'difficulty' => $q->difficulty,
                        'text' => $q->text,
                        'text_hi' => $q->text_hi,
                        'explanation' => $q->explanation ?: "Previous year question ({$year}) solution.",
                        'explanation_hi' => $q->explanation_hi,
                        'image_path' => $q->image_path,
                        'marks' => $q->marks,
                        'source' => Question::SOURCE_PYQ,
                        'year' => $year,
                        'status' => 'active',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    DB::table('question_options')->insert($q->options->map(fn ($o) => [
                        'question_id' => $id,
                        'label' => $o->label,
                        'text' => $o->text,
                        'text_hi' => $o->text_hi,
                        'image_path' => $o->image_path,
                        'is_correct' => $o->is_correct,
                    ])->all());
                    $usedAnywhere[$q->text] = true;
                    $usedInYear[$year][$q->text] = true;
                    $added++;
                }
            }
        });

        return $added;
    }

    /**
     * The subject's own (non-PYQ) active questions with four options, in a fixed mixed order that
     * takes each topic in turn, so every paper covers the whole syllabus.
     *
     * @return Collection<int, Question>
     */
    private function bank(Subject $subject): Collection
    {
        $byTopic = Question::query()->where('subject_id', $subject->id)->where('source', '!=', Question::SOURCE_PYQ)
            ->where('status', 'active')->has('options', '>=', 2)->with('options')
            ->get()
            ->sortBy(fn (Question $q) => crc32("pyq:{$q->id}"))
            ->groupBy('topic_id')->sortKeys()->values()->map->values();

        $ordered = collect();
        $longest = $byTopic->max(fn ($g) => $g->count()) ?? 0;
        for ($i = 0; $i < $longest; $i++) {
            foreach ($byTopic as $group) {
                if (isset($group[$i])) {
                    $ordered->push($group[$i]);
                }
            }
        }

        return $ordered;
    }

    /** @return list<int> the years the other subjects of the class / exam have PYQs for (else config pyq.years) */
    private function courseYears(Subject $subject): array
    {
        $years = DB::table('questions')->where('source', Question::SOURCE_PYQ)->whereNull('deleted_at')->whereNotNull('year')
            ->when($subject->class_id, fn ($q) => $q->where('class_id', $subject->class_id), fn ($q) => $q->where('entrance_exam_id', $subject->entrance_exam_id))
            ->distinct()->orderByDesc('year')->pluck('year')->map(fn ($y) => (int) $y)->all();

        return $years ?: array_map('intval', config('pyq.years', []));
    }
}
