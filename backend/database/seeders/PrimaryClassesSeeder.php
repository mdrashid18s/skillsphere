<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Classes 1–5, each with its own "Elementary Maths" subject (topics and subtopics) and a generated, always-correct question bank
 * (12 questions per subtopic per class, difficulty rising with the class). Idempotent:
 * a class+subtopic pair that already has questions is skipped.
 *
 *   php artisan db:seed --class=PrimaryClassesSeeder
 */
class PrimaryClassesSeeder extends Seeder
{
    private const TOPICS = [
        'Numbers' => ['Place Value', 'Comparing Numbers'],
        'Addition & Subtraction' => ['Addition', 'Subtraction'],
        'Multiplication & Division' => ['Multiplication', 'Division'],
        'Fractions & Money' => ['Fractions', 'Money'],
        'Time & Measurement' => ['Time', 'Measurement'],
    ];

    private const PER_SUBTOPIC = 12;

    public function run(): void
    {
        mt_srand(2026);
        $classCat = Category::query()->updateOrCreate(['slug' => Category::CLASS_WISE], ['name' => 'Class-wise']);

        $inserted = 0;
        foreach (range(1, 5) as $level) {
            $class = SchoolClass::query()->updateOrCreate(['level' => $level], ['category_id' => $classCat->id, 'name' => "Class {$level}", 'slug' => "class-{$level}"]);

            // Each class owns its Elementary Maths subject with its own topics and subtopics.
            $subject = Subject::query()->updateOrCreate(['class_id' => $class->id, 'slug' => 'elementary-maths'], ['name' => 'Elementary Maths', 'icon' => 'sigma', 'display_order' => 1]);
            $subtopics = [];
            $ti = 0;
            foreach (self::TOPICS as $topicName => $subs) {
                $topic = $subject->topics()->updateOrCreate(['slug' => 'elem-'.str($topicName)->slug()], ['name' => $topicName, 'sort_order' => $ti++]);
                foreach ($subs as $si => $subName) {
                    $subtopics[$subName] = $topic->subtopics()->updateOrCreate(['slug' => 'elem-'.str($subName)->slug()], ['name' => $subName, 'sort_order' => $si]);
                }
            }

            foreach ($subtopics as $name => $subtopic) {
                if (Question::query()->where('subtopic_id', $subtopic->id)->exists()) {
                    continue;
                }
                $method = 'q'.str_replace(' ', '', $name);
                $seen = [];
                $rows = [];
                for ($i = 0, $tries = 0; count($rows) < self::PER_SUBTOPIC && $tries < 200; $tries++) {
                    $difficulty = count($rows) < 4 ? 'easy' : (count($rows) < 8 ? 'medium' : 'hard');
                    $step = $difficulty === 'easy' ? 0 : ($difficulty === 'medium' ? 1 : 2);
                    $q = $this->{$method}($level, $step);
                    if (isset($seen[$q['text']])) {
                        continue;
                    }
                    $seen[$q['text']] = true;
                    $rows[] = $q + ['difficulty' => $difficulty];
                }
                $inserted += $this->insert($rows, $classCat->id, $class->id, $subject->id, $subtopic->topic_id, $subtopic->id);
            }
        }

        $this->command?->info("Classes 1–5: inserted {$inserted} questions.");
    }

    /** Biggest number used at a level (+ step makes harder questions use larger numbers). */
    private function max(int $level, int $step): int
    {
        return (int) round([1 => 20, 2 => 100, 3 => 1000, 4 => 10000, 5 => 100000][min(5, $level)] * ($step === 2 ? 1 : ($step === 1 ? 0.6 : 0.3)));
    }

    private function rnd(int $min, int $max): int
    {
        return mt_rand($min, max($min, $max));
    }

    /** Correct answer first, then three distinct, positive distractors. */
    private function options(int|float|string $answer, array $wrong): array
    {
        $out = [(string) $answer];
        foreach ($wrong as $w) {
            if (count($out) === 4) {
                break;
            }
            if ((is_numeric($w) && $w < 0) || in_array((string) $w, $out, true)) {
                continue;
            }
            $out[] = (string) $w;
        }
        $pad = is_numeric($answer) ? (int) $answer : 0;
        for ($k = 1; count($out) < 4; $k++) {
            $cand = (string) ($pad + $k * 3 + 1);
            if (! in_array($cand, $out, true)) {
                $out[] = $cand;
            }
        }

        return $out;
    }

    private function nearby(int $n, int $spread = 10): array
    {
        $spread = max(1, $spread);

        return [$n + $spread, $n - $spread, $n + 1, $n - 1, $n + 2 * $spread];
    }

    private function qPlaceValue(int $level, int $step): array
    {
        $digits = min(6, $level + 1 + ($step > 1 ? 1 : 0));
        $n = $this->rnd(10 ** ($digits - 1), 10 ** $digits - 1);
        $s = (string) $n;
        $pos = $this->rnd(0, strlen($s) - 1);
        while ($s[$pos] === '0') {
            $pos = $this->rnd(0, strlen($s) - 1);
        }
        $digit = (int) $s[$pos];
        $power = strlen($s) - 1 - $pos;
        $value = $digit * 10 ** $power;
        $names = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands', 'lakhs'];

        return [
            'text' => "What is the place value of {$digit} in {$n}?",
            'options' => $this->options($value, [$digit * 10 ** ($power + 1), $digit, $digit * 10 ** max(0, $power - 1), $digit * 10 ** ($power + 2)]),
            'explanation' => "{$digit} is in the {$names[$power]} place, so its value is {$digit} × ".(10 ** $power)." = {$value}.",
        ];
    }

    private function qComparingNumbers(int $level, int $step): array
    {
        $max = (int) $this->max($level, $step);
        $nums = [];
        while (count($nums) < 4) {
            $nums[$this->rnd((int) ($max / 4), $max)] = true;
        }
        $nums = array_keys($nums);
        $greatest = $this->rnd(0, 1) === 1;
        $answer = $greatest ? max($nums) : min($nums);
        $word = $greatest ? 'greatest' : 'smallest';
        shuffle($nums);

        return [
            'text' => "Which number is the {$word}: ".implode(', ', $nums).'?',
            'options' => $this->options($answer, array_values(array_diff($nums, [$answer]))),
            'explanation' => "Compare the digits from the left. {$answer} is the {$word}.",
        ];
    }

    private function qAddition(int $level, int $step): array
    {
        $max = (int) $this->max($level, $step);
        $a = $this->rnd(1, (int) ($max / 2));
        $b = $this->rnd(1, (int) ($max / 2));
        $sum = $a + $b;

        return [
            'text' => "What is {$a} + {$b}?",
            'options' => $this->options($sum, $this->nearby($sum, $level >= 3 ? 100 : 10)),
            'explanation' => "{$a} + {$b} = {$sum}.",
        ];
    }

    private function qSubtraction(int $level, int $step): array
    {
        $max = (int) $this->max($level, $step);
        $a = $this->rnd((int) ($max / 2), $max);
        $b = $this->rnd(1, $a - 1);
        $diff = $a - $b;

        return [
            'text' => "What is {$a} − {$b}?",
            'options' => $this->options($diff, $this->nearby($diff, $level >= 3 ? 100 : 10)),
            'explanation' => "{$a} − {$b} = {$diff}.",
        ];
    }

    private function qMultiplication(int $level, int $step): array
    {
        [$amax, $bmax] = match (true) {
            $level <= 1 => [5, 3 + $step],
            $level === 2 => [10, 5 + $step * 2],
            $level === 3 => [10 + $step * 10, 10],
            $level === 4 => [99, 9 + $step * 10],
            default => [99 + $step * 200, 99],
        };
        $a = $this->rnd(2, $amax);
        $b = $this->rnd(2, $bmax);
        $p = $a * $b;
        $text = $level === 1 ? "There are {$a} bags with {$b} apples in each bag. How many apples are there in all?" : "What is {$a} × {$b}?";

        return [
            'text' => $text,
            'options' => $this->options($p, [$a + $b, $p + $a, $p - $b, $p + $b, $p + 10]),
            'explanation' => "{$a} × {$b} = {$p}.",
        ];
    }

    private function qDivision(int $level, int $step): array
    {
        $divisor = $this->rnd(2, $level <= 2 ? 5 + $step : 9 + $step * 3);
        $quotient = $this->rnd(2, $level <= 2 ? 10 : ($level === 3 ? 20 : 50 + $step * 50));
        $n = $divisor * $quotient;
        $text = $level <= 2 ? "{$n} sweets are shared equally among {$divisor} children. How many sweets does each child get?" : "What is {$n} ÷ {$divisor}?";

        return [
            'text' => $text,
            'options' => $this->options($quotient, [$quotient + 1, $quotient - 1, $quotient + $divisor, $n - $divisor, $quotient * 2]),
            'explanation' => "{$divisor} × {$quotient} = {$n}, so {$n} ÷ {$divisor} = {$quotient}.",
        ];
    }

    private function qFractions(int $level, int $step): array
    {
        if ($level <= 2) {
            $d = [2, 4][$this->rnd(0, $step > 0 ? 1 : 0)];
            $whole = $d * $this->rnd(2, 10 + $step * 5);
            $ans = intdiv($whole, $d);
            $word = $d === 2 ? 'half' : 'one quarter';

            return [
                'text' => "What is {$word} of {$whole}?",
                'options' => $this->options($ans, [$ans * 2, $ans + 1, $ans - 1, $whole - $ans]),
                'explanation' => "{$word} of {$whole} means {$whole} ÷ {$d} = {$ans}.",
            ];
        }
        $d = $this->rnd(3, 6 + $step * 2);
        $num = $this->rnd(1, $d - 1);
        $whole = $d * $this->rnd(2, 10 + $step * 5);
        $ans = intdiv($whole, $d) * $num;

        return [
            'text' => "What is {$num}/{$d} of {$whole}?",
            'options' => $this->options($ans, [intdiv($whole, $d), $ans + $num, $ans + intdiv($whole, $d), $whole - $ans]),
            'explanation' => "1/{$d} of {$whole} is ".intdiv($whole, $d).", so {$num}/{$d} is ".intdiv($whole, $d)." × {$num} = {$ans}.",
        ];
    }

    private function qMoney(int $level, int $step): array
    {
        if ($this->rnd(0, 1) === 0) {
            $coin = [1, 2, 5, 10][$this->rnd(0, 3)];
            $count = $this->rnd(2, 5 + $level * 3 + $step * 5);
            $total = $coin * $count;

            return [
                'text' => "How many ₹{$coin} coins make ₹{$total}?",
                'options' => $this->options($count, [$count + 1, $count - 1, $total, $count * 2]),
                'explanation' => "₹{$total} ÷ ₹{$coin} = {$count} coins.",
            ];
        }
        $max = max(20, (int) ($this->max($level, $step) / 10));
        $paid = $this->rnd((int) ($max / 2), $max);
        $paid = (int) ceil($paid / 10) * 10;
        $cost = $this->rnd(1, $paid - 1);
        $change = $paid - $cost;

        return [
            'text' => "A toy costs ₹{$cost}. You pay ₹{$paid}. How much change do you get back?",
            'options' => $this->options("₹{$change}", ['₹'.($change + 10), '₹'.max(1, $change - 1), '₹'.($change + 1), "₹{$cost}"]),
            'explanation' => "Change = ₹{$paid} − ₹{$cost} = ₹{$change}.",
        ];
    }

    private function qTime(int $level, int $step): array
    {
        if ($level <= 2 || $this->rnd(0, 1) === 0) {
            $h = $this->rnd(1, 2 + $level + $step * 2);
            $m = $h * 60;

            return [
                'text' => "How many minutes are there in {$h} hour".($h > 1 ? 's' : '').'?',
                'options' => $this->options($m, [$h * 100, $h * 30, $m + 10, $h * 24]),
                'explanation' => "1 hour = 60 minutes, so {$h} × 60 = {$m} minutes.",
            ];
        }
        $start = $this->rnd(1, 10) * 60 + $this->rnd(0, 11) * 5;
        $add = $this->rnd(1, 6 + $step * 6) * 5;
        $fmt = fn (int $t) => intdiv($t, 60).':'.str_pad((string) ($t % 60), 2, '0', STR_PAD_LEFT);
        $end = $start + $add;

        return [
            'text' => "A class starts at {$fmt($start)}. It lasts {$add} minutes. When does it end?",
            'options' => $this->options($fmt($end), [$fmt($end + 10), $fmt($end - 5), $fmt($start + $add + 60), $fmt($start + 60)]),
            'explanation' => "{$fmt($start)} + {$add} minutes = {$fmt($end)}.",
        ];
    }

    private function qMeasurement(int $level, int $step): array
    {
        [$big, $small, $factor] = [['m', 'cm', 100], ['kg', 'g', 1000], ['L', 'mL', 1000], ['km', 'm', 1000]][$this->rnd(0, $level <= 2 ? 0 : 3)];
        $n = $this->rnd(1, 3 + $level + $step * 3);
        $ans = $n * $factor;

        return [
            'text' => "How many {$small} are there in {$n} {$big}?",
            'options' => $this->options($ans, [$n * 10, $n * ($factor === 100 ? 1000 : 100), $ans + $factor, $n * $factor * 10]),
            'explanation' => "1 {$big} = {$factor} {$small}, so {$n} {$big} = {$ans} {$small}.",
        ];
    }

    private function insert(array $rows, int $categoryId, int $classId, int $subjectId, int $topicId, int $subtopicId): int
    {
        return DB::transaction(function () use ($rows, $categoryId, $classId, $subjectId, $topicId, $subtopicId) {
            $now = now();
            foreach ($rows as $q) {
                $id = DB::table('questions')->insertGetId([
                    'category_id' => $categoryId,
                    'class_id' => $classId,
                    'entrance_exam_id' => null,
                    'subject_id' => $subjectId,
                    'topic_id' => $topicId,
                    'subtopic_id' => $subtopicId,
                    'difficulty' => $q['difficulty'],
                    'text' => $q['text'],
                    'explanation' => $q['explanation'],
                    'marks' => 4,
                    'status' => 'active',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $order = [0, 1, 2, 3];
                shuffle($order);
                $opts = [];
                foreach (['A', 'B', 'C', 'D'] as $i => $label) {
                    $opts[] = ['question_id' => $id, 'label' => $label, 'text' => $q['options'][$order[$i]], 'is_correct' => $order[$i] === 0];
                }
                DB::table('question_options')->insert($opts);
            }

            return count($rows);
        });
    }
}
