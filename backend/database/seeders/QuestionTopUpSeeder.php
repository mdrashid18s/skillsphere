<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Tops up every subtopic to TARGET active questions (one full test per subtopic).
 *
 * Numerical subtopics use generators: the numbers are random, the answer is calculated, and
 * the distractors are typical mistakes. Fact-based subtopics (biology, chemistry concepts) use
 * reviewed fact tables. Same subject + subtopic gets the same pool in every class / exam, as the
 * starter bank does. Idempotent: existing questions are kept, duplicates are skipped.
 *
 *   php artisan db:seed --class=QuestionTopUpSeeder
 */
class QuestionTopUpSeeder extends Seeder
{
    public const TARGET = 50;

    /** @var array<string, list<array{t: string, o: list<string>, e: string, d: string}>> */
    private array $pools = [];

    public function run(): void
    {
        $generators = $this->generators();
        $subtopics = DB::table('subtopics')
            ->join('topics', 'topics.id', '=', 'subtopics.topic_id')
            ->join('subjects', 'subjects.id', '=', 'topics.subject_id')
            ->select('subtopics.id', 'subtopics.name AS subtopic', 'topics.id AS topic_id', 'subjects.id AS subject_id', 'subjects.name AS subject', 'subjects.class_id', 'subjects.entrance_exam_id')
            ->orderBy('subtopics.id')->get();

        $classCat = Category::idFor(Category::CLASS_WISE);
        $examCat = Category::idFor(Category::ENTRANCE);

        $inserted = 0;
        $short = [];
        foreach ($subtopics as $st) {
            $key = "{$st->subject}|{$st->subtopic}";
            $have = DB::table('questions')->where('subtopic_id', $st->id)->whereNull('deleted_at')->where('status', 'active')->count();
            if ($have >= self::TARGET) {
                continue;
            }
            if (! isset($generators[$key])) {
                $short[$key] = 'no generator';

                continue;
            }
            $existing = DB::table('questions')->where('subtopic_id', $st->id)->pluck('text')->map(fn ($t) => self::norm($t))->flip();
            $need = self::TARGET - $have;
            $rows = [];
            foreach ($this->pool($key, $generators[$key]) as $q) {
                if (count($rows) >= $need) {
                    break;
                }
                if (isset($existing[self::norm($q['t'])])) {
                    continue;
                }
                $rows[] = $q;
            }
            if (count($rows) < $need) {
                $short[$key] = 'short by '.($need - count($rows));
            }
            $inserted += $this->insert($rows, [
                'category_id' => $st->class_id ? $classCat : $examCat,
                'class_id' => $st->class_id,
                'entrance_exam_id' => $st->entrance_exam_id,
                'subject_id' => $st->subject_id,
                'topic_id' => $st->topic_id,
                'subtopic_id' => $st->id,
            ]);
        }

        $this->command?->info("Question top-up: inserted {$inserted} questions.");
        foreach ($short as $k => $why) {
            $this->command?->warn("  {$k}: {$why}");
        }
    }

    /** @param list<array{t: string, o: list<string>, e: string, d: string}> $rows */
    private function insert(array $rows, array $scope): int
    {
        return DB::transaction(function () use ($rows, $scope) {
            $now = now();
            foreach ($rows as $q) {
                $id = DB::table('questions')->insertGetId($scope + [
                    'difficulty' => $q['d'], 'text' => $q['t'], 'explanation' => $q['e'], 'marks' => 4,
                    'status' => 'active', 'source' => 'practice', 'created_at' => $now, 'updated_at' => $now,
                ]);
                // o[0] is the correct answer; store it under a random label.
                $order = [0, 1, 2, 3];
                shuffle($order);
                $opts = [];
                foreach (['A', 'B', 'C', 'D'] as $i => $label) {
                    $opts[] = ['question_id' => $id, 'label' => $label, 'text' => $q['o'][$order[$i]], 'is_correct' => $order[$i] === 0];
                }
                DB::table('question_options')->insert($opts);
            }

            return count($rows);
        });
    }

    /** Up to 90 unique questions from a generator (deterministic per subtopic). */
    private function pool(string $key, callable $gen): array
    {
        if (isset($this->pools[$key])) {
            return $this->pools[$key];
        }
        mt_srand(crc32($key));
        $out = [];
        for ($i = 0; $i < 4000 && count($out) < 90; $i++) {
            $q = $gen($i);
            if ($q && ! isset($out[self::norm($q['t'])])) {
                $out[self::norm($q['t'])] = $q;
            }
        }
        mt_srand();

        return $this->pools[$key] = array_values($out);
    }

    private static function norm(string $t): string
    {
        return mb_strtolower(preg_replace('/\s+/u', ' ', trim($t)));
    }

    /* ================================================================== helpers */

    private static function r(int $a, int $b): int
    {
        return mt_rand($a, $b);
    }

    private static function pick(array $a): mixed
    {
        return $a[array_rand($a)];
    }

    /** 12 → "12", 2.5 → "2.5", 0.3333 → "0.33". */
    private static function f(float $x, int $dp = 2): string
    {
        if (abs($x - round($x)) < 1e-9) {
            return (string) (int) round($x);
        }
        $s = rtrim(rtrim(number_format($x, $dp, '.', ''), '0'), '.');

        return $s === '-0' ? '0' : $s;
    }

    private static function gcd(int $a, int $b): int
    {
        return $b === 0 ? abs($a) : self::gcd($b, $a % $b);
    }

    /** 6/8 → "3/4", 4/4 → "1". */
    private static function frac(int $a, int $b): string
    {
        $g = max(1, self::gcd($a, $b));
        [$a, $b] = [intdiv($a, $g), intdiv($b, $g)];

        return $b === 1 ? (string) $a : "{$a}/{$b}";
    }

    /** One question; null when the options are not four distinct values. */
    private static function q(string $text, string $correct, array $wrong, string $exp, string $diff): ?array
    {
        $wrong = array_values(array_unique(array_filter(array_map('strval', $wrong), fn ($w) => $w !== '' && $w !== $correct)));
        if (count($wrong) < 3) {
            return null;
        }
        shuffle($wrong);

        return ['t' => $text, 'o' => [$correct, $wrong[0], $wrong[1], $wrong[2]], 'e' => $exp, 'd' => $diff];
    }

    /** Numeric question: candidates are typical mistakes; padded with near values. */
    private static function num(string $text, float $c, array $cands, string $unit, string $exp, string $diff, int $dp = 2): ?array
    {
        $fmt = fn (float $v) => self::f($v, $dp).$unit;
        $correct = $fmt($c);
        $wrong = [];
        foreach ($cands as $v) {
            if (is_finite($v) && ($c < 0 || $v >= 0)) {
                $wrong[] = $fmt($v);
            }
        }
        // Whole-number answers get whole-number distractors.
        $step = abs($c - round($c)) < 1e-9 ? max(1, (int) round(abs($c) / 10)) : max(1, abs($c) / 10);
        foreach ([1, -1, 2, -2, 3] as $k) {
            $wrong[] = $fmt($c + $k * $step);
        }

        return self::q($text, $correct, array_slice(array_values(array_unique(array_diff($wrong, [$correct]))), 0, 3), $exp, $diff);
    }

    /** Pick question from a table: the other rows' answers are the distractors. */
    private static function fromTable(array $rows, int $col, callable $text, callable $exp, string $diff): ?array
    {
        $row = self::pick($rows);
        $others = array_values(array_unique(array_filter(array_map(fn ($r) => $r[$col], $rows), fn ($v) => $v !== $row[$col])));
        shuffle($others);

        return self::q($text($row), $row[$col], array_slice($others, 0, 3), $exp($row), $diff);
    }

    /** Static fact questions: [text, correct, w1, w2, w3, explanation, difficulty]. */
    private static function facts(array $list): callable
    {
        return function (int $i) use ($list) {
            $f = $list[$i % count($list)];

            return self::q($f[0], $f[1], [$f[2], $f[3], $f[4]], $f[5], $f[6] ?? 'medium');
        };
    }

    /** Several generators combined, each picked in turn. */
    private static function mix(callable ...$gens): callable
    {
        // Random pick (seeded per subtopic), so nested mixes do not lock onto one generator.
        return fn (int $i) => $gens[mt_rand(0, count($gens) - 1)]($i);
    }

    /* ================================================================== generators */

    /** @return array<string, callable> */
    private function generators(): array
    {
        $g = [];

        /* ---------------------------------------------------- Elementary Maths (Class 1–5) */
        $g['Elementary Maths|Addition'] = self::mix(
            function () {
                [$a, $b] = [self::r(11, 89), self::r(11, 89)];

                return self::num("What is {$a} + {$b}?", $a + $b, [$a + $b + 10, $a + $b - 10, $a + $b + 1], '', "{$a} + {$b} = ".($a + $b).'.', 'easy');
            },
            function () {
                [$a, $b] = [self::r(105, 689), self::r(105, 299)];

                return self::num("Add: {$a} + {$b} = ?", $a + $b, [$a + $b + 100, $a + $b - 10, $a + $b + 10], '', "Add ones, then tens, then hundreds: {$a} + {$b} = ".($a + $b).'.', 'medium');
            },
            function () {
                $n = self::pick(['Riya', 'Aman', 'Sara', 'Kabir', 'Meera', 'Arjun']);
                $o = self::pick(['pencils', 'marbles', 'stickers', 'books', 'flowers']);
                [$a, $b] = [self::r(12, 58), self::r(9, 41)];

                return self::num("{$n} has {$a} {$o} and gets {$b} more. How many {$o} does {$n} have now?", $a + $b, [$a - $b, $a + $b + 1, $a + $b - 10], '', "Getting more means adding: {$a} + {$b} = ".($a + $b).'.', 'easy');
            },
            function () {
                [$a, $b, $c] = [self::r(12, 40), self::r(12, 40), self::r(12, 40)];

                return self::num("What is {$a} + {$b} + {$c}?", $a + $b + $c, [$a + $b, $a + $b + $c + 10, $a + $b + $c - 1], '', "{$a} + {$b} = ".($a + $b).', then + '.$c.' = '.($a + $b + $c).'.', 'medium');
            },
            function () {
                [$a, $b] = [self::r(1200, 4800), self::r(1100, 3900)];

                return self::num("Find the sum: {$a} + {$b}", $a + $b, [$a + $b + 1000, $a + $b - 100, $a + $b + 10], '', "{$a} + {$b} = ".($a + $b).'.', 'hard');
            },
        );

        $g['Elementary Maths|Subtraction'] = self::mix(
            function () {
                $a = self::r(30, 99);
                $b = self::r(11, $a - 5);

                return self::num("What is {$a} − {$b}?", $a - $b, [$a + $b, $a - $b + 10, $a - $b - 1], '', "{$a} − {$b} = ".($a - $b).'.', 'easy');
            },
            function () {
                $a = self::r(400, 999);
                $b = self::r(105, $a - 50);

                return self::num("Subtract: {$a} − {$b} = ?", $a - $b, [$a - $b + 100, $a - $b - 10, $a - $b + 10], '', "Borrow where needed: {$a} − {$b} = ".($a - $b).'.', 'medium');
            },
            function () {
                $n = self::pick(['Riya', 'Aman', 'Sara', 'Kabir', 'Meera', 'Arjun']);
                $o = self::pick(['toffees', 'balloons', 'apples', 'cards', 'coins']);
                $a = self::r(25, 90);
                $b = self::r(6, $a - 5);

                return self::num("{$n} had {$a} {$o} and gave away {$b}. How many {$o} are left?", $a - $b, [$a + $b, $a - $b + 1, $a - $b - 10], '', "Giving away means subtracting: {$a} − {$b} = ".($a - $b).'.', 'easy');
            },
            function () {
                $a = self::r(2000, 9000);
                $b = self::r(1000, $a - 100);

                return self::num("Find the difference between {$a} and {$b}.", $a - $b, [$a + $b, $a - $b + 1000, $a - $b - 10], '', "{$a} − {$b} = ".($a - $b).'.', 'hard');
            },
            function () {
                $b = self::r(15, 60);
                $d = self::r(10, 40);

                return self::num("What number must be added to {$b} to get ".($b + $d).'?', $d, [$b + $d, $d + 10, $d - 1], '', 'Missing number = '.($b + $d)." − {$b} = {$d}.", 'medium');
            },
        );

        $g['Elementary Maths|Multiplication'] = self::mix(
            function () {
                [$a, $b] = [self::r(2, 10), self::r(2, 10)];

                return self::num("What is {$a} × {$b}?", $a * $b, [$a + $b, $a * $b + $a, $a * $b - $b], '', "{$a} × {$b} = ".($a * $b).'.', 'easy');
            },
            function () {
                [$a, $b] = [self::r(12, 49), self::r(3, 9)];

                return self::num("Multiply: {$a} × {$b} = ?", $a * $b, [$a * $b + 10, $a * $b - $b, $a + $b], '', "{$a} × {$b} = ".($a * $b).'.', 'medium');
            },
            function () {
                [$a, $b] = [self::r(3, 12), self::r(4, 12)];
                $o = self::pick(['boxes', 'packets', 'baskets', 'bags']);
                $it = self::pick(['crayons', 'biscuits', 'mangoes', 'buttons']);

                return self::num("There are {$a} {$o} with {$b} {$it} in each. How many {$it} are there in all?", $a * $b, [$a + $b, $a * $b + $b, $a * $b - 1], '', "Equal groups: {$a} × {$b} = ".($a * $b).'.', 'easy');
            },
            function () {
                [$a, $b] = [self::r(21, 99), self::r(11, 25)];

                return self::num("Find {$a} × {$b}.", $a * $b, [$a * $b + 10, $a * $b - $a, $a * ($b - 1)], '', "{$a} × {$b} = ".($a * $b).'.', 'hard');
            },
            function () {
                $a = self::r(2, 9);
                $b = self::pick([10, 100, 1000]);

                return self::num("What is {$a} × {$b}?", $a * $b, [$a * $b * 10, $a * $b / 10, $a + $b], '', "Multiplying by {$b} adds zeros: {$a} × {$b} = ".($a * $b).'.', 'easy');
            },
        );

        $g['Elementary Maths|Division'] = self::mix(
            function () {
                [$b, $q] = [self::r(2, 10), self::r(2, 10)];
                $a = $b * $q;

                return self::num("What is {$a} ÷ {$b}?", $q, [$q + 1, $q - 1, $a - $b], '', "{$b} × {$q} = {$a}, so {$a} ÷ {$b} = {$q}.", 'easy');
            },
            function () {
                [$b, $q] = [self::r(3, 9), self::r(11, 40)];
                $a = $b * $q;
                $o = self::pick(['sweets', 'pencils', 'stickers', 'apples']);
                $k = self::pick(['children', 'friends', 'students']);

                return self::num("{$a} {$o} are shared equally among {$b} {$k}. How many does each get?", $q, [$q + 1, $a - $b, $q * 2], '', "Share equally means divide: {$a} ÷ {$b} = {$q}.", 'medium');
            },
            function () {
                [$b, $q] = [self::r(3, 9), self::r(5, 20)];
                $rem = self::r(1, $b - 1);
                $a = $b * $q + $rem;

                return self::num("What is the remainder when {$a} is divided by {$b}?", $rem, [$q, $rem + 1, $b - $rem === $rem ? $rem + 2 : $b - $rem], '', "{$b} × {$q} = ".($b * $q).", and {$a} − ".($b * $q)." = {$rem}.", 'hard');
            },
            function () {
                [$b, $q] = [self::r(2, 9), self::r(101, 250)];
                $a = $b * $q;

                return self::num("Divide: {$a} ÷ {$b} = ?", $q, [$q + 10, $q - 1, $q * 10], '', "{$a} ÷ {$b} = {$q} (check: {$b} × {$q} = {$a}).", 'hard');
            },
        );

        $g['Elementary Maths|Comparing Numbers'] = self::mix(
            function () {
                $ns = [];
                while (count($ns) < 4) {
                    $ns[self::r(101, 999)] = true;
                }
                $ns = array_keys($ns);
                $big = max($ns);

                return self::q('Which number is the greatest? '.implode(', ', $ns), (string) $big, array_map('strval', array_diff($ns, [$big])), "Compare hundreds first, then tens, then ones: {$big} is the greatest.", 'easy');
            },
            function () {
                $ns = [];
                while (count($ns) < 4) {
                    $ns[self::r(1001, 9999)] = true;
                }
                $ns = array_keys($ns);
                $small = min($ns);

                return self::q('Which number is the smallest? '.implode(', ', $ns), (string) $small, array_map('strval', array_diff($ns, [$small])), "Compare thousands first: {$small} is the smallest.", 'medium');
            },
            function () {
                $ns = [];
                while (count($ns) < 4) {
                    $ns[self::r(10, 99)] = true;
                }
                $ns = array_keys($ns);
                $asc = $ns;
                sort($asc);
                $desc = array_reverse($asc);
                $mix1 = [$asc[1], $asc[0], $asc[2], $asc[3]];
                $mix2 = [$asc[0], $asc[2], $asc[1], $asc[3]];

                return self::q('Arrange in ascending order (smallest first): '.implode(', ', $ns), implode(', ', $asc), [implode(', ', $desc), implode(', ', $mix1), implode(', ', $mix2)], 'Ascending order goes from the smallest to the greatest: '.implode(' < ', $asc).'.', 'medium');
            },
            function () {
                $a = self::r(100, 999);
                $b = self::r(100, 999);
                if ($a === $b) {
                    return null;
                }
                $c = $a > $b ? "{$a} > {$b}" : "{$a} < {$b}";
                $w = $a > $b ? ["{$a} < {$b}", "{$a} = {$b}", "{$b} > {$a}"] : ["{$a} > {$b}", "{$a} = {$b}", "{$b} < {$a}"];

                return self::q('Which statement is correct?', $c, $w, "{$a} is ".($a > $b ? 'greater' : 'smaller')." than {$b}, so {$c}.", 'easy');
            },
            function () {
                $n = self::r(1000, 9899);

                return self::num("What number comes just after {$n}?", $n + 1, [$n - 1, $n + 10, $n + 100], '', 'The successor is one more: '.($n + 1).'.', 'easy');
            },
        );

        $g['Elementary Maths|Place Value'] = self::mix(
            function () {
                // Digits all different so the asked digit appears once.
                $digits = range(1, 9);
                shuffle($digits);
                $len = self::pick([3, 4, 4, 5]);
                $d = array_slice($digits, 0, $len);
                $n = (int) implode('', $d);
                $pos = self::r(0, $len - 1);
                $digit = $d[$pos];
                $power = $len - 1 - $pos;
                $names = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands'];
                $val = $digit * 10 ** $power;

                return self::num("What is the place value of {$digit} in ".number_format($n, 0, '.', ',').'?', $val, [$digit, $digit * 10 ** ($power + 1), $power > 0 ? $digit * 10 ** ($power - 1) : $digit * 100], '', "{$digit} is in the {$names[$power]} place, so its value is {$digit} × ".(10 ** $power)." = {$val}.", $len > 3 ? 'medium' : 'easy');
            },
            function () {
                [$th, $h, $t, $o] = [self::r(1, 9), self::r(0, 9), self::r(0, 9), self::r(1, 9)];
                $n = $th * 1000 + $h * 100 + $t * 10 + $o;

                return self::num("Which number is {$th} thousands + {$h} hundreds + {$t} tens + {$o} ones?", $n, [$o * 1000 + $t * 100 + $h * 10 + $th, $th * 100 + $h * 10 + $t, $n + 100], '', "{$th}000 + {$h}00 + {$t}0 + {$o} = {$n}.", 'medium');
            },
            function () {
                $n = self::r(10001, 99999);
                $s = (string) $n;

                return self::q('Which is the expanded form of '.number_format($n, 0, '.', ',').'?', implode(' + ', array_map(fn ($i) => $s[$i] * 10 ** (4 - $i), range(0, 4))), [
                    implode(' + ', array_map(fn ($i) => $s[$i] * 10 ** (3 - $i < 0 ? 0 : 3 - $i), range(0, 4))),
                    implode(' + ', array_map(fn ($i) => (int) $s[$i], range(0, 4))),
                    implode(' + ', array_map(fn ($i) => $s[4 - $i] * 10 ** (4 - $i), range(0, 4))),
                ], 'Write each digit times its place value.', 'hard');
            },
            function () {
                $n = self::r(1000, 9999);

                return self::num("How many hundreds are there in {$n} (complete hundreds)?", intdiv($n, 100), [intdiv($n % 1000, 100), intdiv($n, 10), intdiv($n, 1000)], '', "{$n} ÷ 100 = ".intdiv($n, 100).' complete hundreds.', 'hard');
            },
        );

        $g['Elementary Maths|Fractions'] = self::mix(
            function () {
                $k = self::pick([2, 3, 4, 5, 10]);
                $n = $k * self::r(2, 12);

                return self::num("What is 1/{$k} of {$n}?", $n / $k, [$n * $k, $n - $k, $n / $k + 1], '', "1/{$k} of {$n} = {$n} ÷ {$k} = ".($n / $k).'.', 'easy');
            },
            function () {
                $d = self::pick([5, 7, 8, 9, 10, 11, 12]);
                $a = self::r(1, $d - 3);
                $b = self::r(1, $d - 1 - $a);

                return self::q("What is {$a}/{$d} + {$b}/{$d}?", ($a + $b)."/{$d}", [($a + $b).'/'.(2 * $d), "{$a}{$b}/{$d}", ($a * $b)."/{$d}"], "Same denominators: add the numerators. {$a} + {$b} = ".($a + $b).', so the answer is '.($a + $b)."/{$d}.", 'medium');
            },
            function () {
                $b = self::pick([2, 3, 4, 5]);
                $a = self::r(1, $b - 1);
                if (self::gcd($a, $b) !== 1) {
                    return null;
                }
                $m = self::r(2, 5);

                return self::q("Which fraction is equal to {$a}/{$b}?", ($a * $m).'/'.($b * $m), [($a + $m).'/'.($b + $m), ($a * $m).'/'.$b, $a.'/'.($b * $m)], "Multiply the top and bottom by {$m}: {$a}/{$b} = ".($a * $m).'/'.($b * $m).'.', 'medium');
            },
            function () {
                $d = self::r(5, 12);
                $x = self::r(1, $d - 1);
                $y = self::r(1, $d - 1);
                if ($x === $y) {
                    return null;
                }

                return self::q("Which is greater: {$x}/{$d} or {$y}/{$d}?", max($x, $y)."/{$d}", [min($x, $y)."/{$d}", 'Both are equal', 'Cannot be compared'], 'With the same denominator, the bigger numerator is the bigger fraction.', 'easy');
            },
            function () {
                $d = self::pick([4, 5, 6, 8, 10]);
                $a = self::r(1, $d - 1);

                return self::num("A cake is cut into {$d} equal pieces and {$a} are eaten. How many pieces are left?", $d - $a, [$a, $d + $a, $d - $a + 1], '', "{$d} − {$a} = ".($d - $a).' pieces, that is '.($d - $a)."/{$d} of the cake.", 'easy');
            },
        );

        $g['Elementary Maths|Money'] = self::mix(
            function () {
                $p = self::r(12, 95);

                return self::num("A toy costs ₹{$p}. You pay with a ₹100 note. How much change do you get?", 100 - $p, [100 + $p, 100 - $p + 10, $p], '', "Change = ₹100 − ₹{$p} = ₹".(100 - $p).'.', 'easy');
            },
            function () {
                $c = self::pick([2, 5, 10]);
                $n = $c * self::r(3, 20);

                return self::num("How many ₹{$c} coins make ₹{$n}?", $n / $c, [$n * $c, $n - $c, $n / $c + 1], '', "₹{$n} ÷ ₹{$c} = ".($n / $c).' coins.', 'medium');
            },
            function () {
                [$a, $b] = [self::r(1, 5), self::r(1, 9)];

                return self::num("What is the total of {$a} notes of ₹50 and {$b} coins of ₹10?", $a * 50 + $b * 10, [$a * 10 + $b * 50, $a * 50 + $b, ($a + $b) * 50], '', "{$a} × 50 + {$b} × 10 = ".($a * 50).' + '.($b * 10).' = ₹'.($a * 50 + $b * 10).'.', 'medium');
            },
            function () {
                [$p, $n] = [self::r(12, 45), self::r(3, 9)];
                $it = self::pick(['notebooks', 'pens', 'erasers', 'ice creams']);

                return self::num("One of the {$it} costs ₹{$p}. What do {$n} of them cost?", $p * $n, [$p + $n, $p * $n + $p, $p * ($n - 1)], '', "₹{$p} × {$n} = ₹".($p * $n).'.', 'medium');
            },
            function () {
                $r = self::r(2, 9);
                $pz = self::pick([25, 50, 75]);

                return self::num("How many paise are there in ₹{$r} and {$pz} paise?", $r * 100 + $pz, [$r * 10 + $pz, $r + $pz, $r * 1000 + $pz], ' paise', "₹1 = 100 paise, so {$r} × 100 + {$pz} = ".($r * 100 + $pz).' paise.', 'hard');
            },
        );

        $g['Elementary Maths|Measurement'] = self::mix(
            function () {
                $m = self::r(2, 15);

                return self::num("How many centimetres are there in {$m} metres?", $m * 100, [$m * 10, $m * 1000, $m + 100], ' cm', "1 m = 100 cm, so {$m} m = ".($m * 100).' cm.', 'easy');
            },
            function () {
                [$m, $c] = [self::r(1, 9), self::r(5, 95)];

                return self::num("Write {$m} m {$c} cm in centimetres.", $m * 100 + $c, [$m * 10 + $c, $m + $c, $m * 1000 + $c], ' cm', "{$m} m = ".($m * 100)." cm; add {$c} cm to get ".($m * 100 + $c).' cm.', 'medium');
            },
            function () {
                $kg = self::r(2, 12);

                return self::num("How many grams are there in {$kg} kg?", $kg * 1000, [$kg * 100, $kg * 10, $kg * 10000], ' g', "1 kg = 1000 g, so {$kg} kg = ".($kg * 1000).' g.', 'easy');
            },
            function () {
                $l = self::r(2, 9);
                $ml = self::pick([250, 500, 750]);

                return self::num("How many millilitres are there in {$l} litres {$ml} millilitres?", $l * 1000 + $ml, [$l * 100 + $ml, $l + $ml, $l * 1000], ' mL', "{$l} L = ".($l * 1000)." mL; add {$ml} mL.", 'medium');
            },
            function () {
                $km = self::r(2, 9);
                $m = self::pick([100, 250, 500]);

                return self::num("How many metres are there in {$km} km {$m} m?", $km * 1000 + $m, [$km * 100 + $m, $km + $m, $km * 10000 + $m], ' m', "1 km = 1000 m, so {$km} km {$m} m = ".($km * 1000 + $m).' m.', 'hard');
            },
            function () {
                [$a, $b] = [self::r(20, 70), self::r(10, 60)];

                return self::num("A ribbon is {$a} cm long and another is {$b} cm long. What is their total length?", $a + $b, [abs($a - $b), $a + $b + 10, $a * $b], ' cm', "{$a} + {$b} = ".($a + $b).' cm.', 'easy');
            },
        );

        $g['Elementary Maths|Time'] = self::mix(
            function () {
                $h = self::r(2, 9);

                return self::num("How many minutes are there in {$h} hours?", $h * 60, [$h * 100, $h * 24, $h * 30], ' minutes', "1 hour = 60 minutes, so {$h} × 60 = ".($h * 60).' minutes.', 'easy');
            },
            function () {
                $w = self::r(2, 8);

                return self::num("How many days are there in {$w} weeks?", $w * 7, [$w * 5, $w * 10, $w + 7], ' days', "1 week = 7 days, so {$w} × 7 = ".($w * 7).' days.', 'easy');
            },
            function () {
                $d = self::r(2, 5);

                return self::num("How many hours are there in {$d} days?", $d * 24, [$d * 12, $d * 60, $d * 20], ' hours', "1 day = 24 hours, so {$d} × 24 = ".($d * 24).' hours.', 'medium');
            },
            function () {
                $h = self::r(1, 10);
                $m = self::pick([0, 10, 15, 20, 30, 40, 45]);
                $add = self::pick([15, 20, 25, 30, 35, 45]);
                $t = $h * 60 + $m + $add;
                $fmt = fn ($mins) => (intdiv($mins, 60) > 12 ? intdiv($mins, 60) - 12 : intdiv($mins, 60)).':'.str_pad((string) ($mins % 60), 2, '0', STR_PAD_LEFT);

                return self::q("A clock shows {$fmt($h * 60 + $m)}. What time will it show {$add} minutes later?", $fmt($t), [$fmt($t + 10), $fmt($t - 5), $fmt($h * 60 + $m + $add + 60)], 'Add the minutes; every 60 minutes makes one hour.', 'medium');
            },
            function () {
                $mins = self::r(2, 6) * 60 + self::pick([15, 30, 45]);

                return self::q("Write {$mins} minutes in hours and minutes.", intdiv($mins, 60).' h '.($mins % 60).' min', [intdiv($mins, 100).' h '.($mins % 100).' min', (intdiv($mins, 60) + 1).' h '.($mins % 60).' min', intdiv($mins, 60).' h '.(60 - $mins % 60).' min'], "{$mins} ÷ 60 = ".intdiv($mins, 60).' remainder '.($mins % 60).'.', 'hard');
            },
            function () {
                $mo = self::pick([['January', 31], ['February (non-leap year)', 28], ['April', 30], ['June', 30], ['August', 31], ['September', 30], ['November', 30], ['December', 31]]);

                return self::q("How many days are there in {$mo[0]}?", (string) $mo[1], array_diff(['28', '29', '30', '31'], [(string) $mo[1]]), "{$mo[0]} has {$mo[1]} days.", 'easy');
            },
        );

        /* ---------------------------------------------------- Mathematics */
        $g['Mathematics|Linear Equations'] = self::mix(
            function () {
                [$a, $x, $b] = [self::r(2, 9), self::r(-8, 15), self::r(-20, 20)];
                $c = $a * $x + $b;
                $bs = $b < 0 ? ' − '.abs($b) : ' + '.$b;

                return self::num("Solve for x: {$a}x{$bs} = {$c}", $x, [$x + 1, -$x, ($c + $b) / $a], '', "{$a}x = {$c} − ({$b}) = ".($c - $b).', so x = '.($c - $b)."/{$a} = {$x}.", 'easy');
            },
            function () {
                [$a, $c, $x] = [self::r(3, 9), self::r(1, 2), self::r(2, 12)];
                $b = self::r(1, 15);
                $d = ($a - $c) * $x + $b;

                return self::num("Solve: {$a}x + {$b} = ".($c === 1 ? '' : $c)."x + {$d}", $x, [$x + 2, ($d + $b) / max(1, $a - $c), -$x], '', 'Collect x terms: '.($a - $c)."x = {$d} − {$b} = ".($d - $b).", so x = {$x}.", 'medium');
            },
            function () {
                $n = self::r(10, 60);
                $s = 2 * $n + 1;

                return self::num("The sum of two consecutive integers is {$s}. What is the larger integer?", $n + 1, [$n, $n + 2, $s / 2], '', "n + (n + 1) = {$s} → n = {$n}; the larger is ".($n + 1).'.', 'medium');
            },
            function () {
                [$x, $y] = [self::r(10, 50), self::r(2, 30)];
                $a = max($x, $y);
                $b = min($x, $y);
                if ($a === $b) {
                    return null;
                }

                return self::num('Two numbers add up to '.($a + $b).' and differ by '.($a - $b).'. What is the larger number?', $a, [$b, $a + $b, ($a + $b) / 2], '', 'Larger = (sum + difference)/2 = ('.($a + $b).' + '.($a - $b).")/2 = {$a}.", 'hard');
            },
            function () {
                [$x, $k] = [self::r(2, 12) * 2, self::pick([2, 3, 4])];
                $b = self::r(1, 9);
                $c = intdiv($x, 2) + $b;

                return self::num("Solve: x/2 + {$b} = {$c}", $x, [$x / 2, $x + 2, $c * 2], '', "x/2 = {$c} − {$b} = ".($c - $b).', so x = '.(2 * ($c - $b)).'.', 'medium');
            },
            function () {
                $age = self::r(8, 16);
                $mult = self::pick([2, 3, 4]);
                $sum = $age * (1 + $mult);

                return self::num("A father is {$mult} times as old as his son. Their ages add up to {$sum} years. How old is the son?", $age, [$age * $mult, $sum / $mult, $age + 2], ' years', "s + {$mult}s = {$sum} → ".(1 + $mult)."s = {$sum} → s = {$age}.", 'hard');
            },
        );

        $g['Mathematics|Quadratic Equations'] = self::mix(
            function () {
                [$p, $q] = [self::r(-7, 9), self::r(-7, 9)];
                if ($p === 0 || $q === 0) {
                    return null;
                }
                $eq = self::quad(1, -($p + $q), $p * $q);

                return self::num("Find the sum of the roots of {$eq} = 0.", $p + $q, [-($p + $q), $p * $q, $p + $q + 1], '', 'Sum of roots = −b/a = '.($p + $q).'.', 'easy');
            },
            function () {
                [$p, $q] = [self::r(-7, 9), self::r(-7, 9)];
                if ($p === 0 || $q === 0) {
                    return null;
                }
                $eq = self::quad(1, -($p + $q), $p * $q);

                return self::num("Find the product of the roots of {$eq} = 0.", $p * $q, [-$p * $q, $p + $q, $p * $q + 1], '', 'Product of roots = c/a = '.($p * $q).'.', 'easy');
            },
            function () {
                [$p, $q] = [self::r(-6, 8), self::r(-6, 8)];
                if ($p === $q || $p === -$q) {
                    return null;
                }
                $eq = self::quad(1, -($p + $q), $p * $q);
                $fmt = fn ($a, $b) => min($a, $b).', '.max($a, $b);

                return self::q("Solve: {$eq} = 0", $fmt($p, $q), [$fmt(-$p, -$q), $fmt($p, -$q), $fmt(-$p, $q)], "It factorises as (x − {$p})(x − {$q}) = 0, so x = ".$fmt($p, $q).'.', 'medium');
            },
            function () {
                [$a, $b, $c] = [self::r(1, 4), self::r(-9, 9), self::r(-9, 9)];
                if ($c === 0) {
                    return null;
                }
                $D = $b * $b - 4 * $a * $c;
                $eq = self::quad($a, $b, $c);

                return self::num("Find the discriminant of {$eq} = 0.", $D, [$b * $b + 4 * $a * $c, $b - 4 * $a * $c, -$D === $D ? $D + 4 : -$D], '', "D = b² − 4ac = {$b}² − 4({$a})({$c}) = {$D}.", 'medium');
            },
            function () {
                [$a, $b, $c] = [self::r(1, 4), self::r(-8, 8), self::r(-6, 9)];
                $D = $b * $b - 4 * $a * $c;
                $nature = $D > 0 ? 'Real and distinct' : ($D === 0 ? 'Real and equal' : 'Not real (complex)');

                return self::q('What is the nature of the roots of '.self::quad($a, $b, $c).' = 0?', $nature, array_diff(['Real and distinct', 'Real and equal', 'Not real (complex)', 'Both roots are zero'], [$nature]), "D = {$b}² − 4({$a})({$c}) = {$D}, which is ".($D > 0 ? 'positive' : ($D === 0 ? 'zero' : 'negative')).'.', 'hard');
            },
            function () {
                $k = self::r(2, 9);

                return self::num('For what positive value of k does x² − '.(2 * $k)."x + c = 0 have equal roots when c = k²? Find c if k = {$k}.", $k * $k, [2 * $k, $k, $k * $k + 1], '', 'Equal roots need D = 0: (2k)² − 4c = 0 → c = k² = '.($k * $k).'.', 'hard');
            },
        );

        $g['Mathematics|Differentiation'] = self::mix(
            function () {
                [$a, $n, $x] = [self::r(2, 6), self::r(2, 4), self::r(1, 3)];
                $d = $a * $n * $x ** ($n - 1);

                return self::num("If f(x) = {$a}x".self::sup($n).", find f′({$x}).", $d, [$a * $x ** $n, $a * $n * $x ** $n, $n * $x ** ($n - 1)], '', 'f′(x) = '.($a * $n).'x'.self::sup($n - 1).", so f′({$x}) = {$d}.", 'easy');
            },
            function () {
                [$a, $b, $c, $x] = [self::r(1, 6), self::r(-8, 8), self::r(-9, 9), self::r(-3, 4)];
                $d = 2 * $a * $x + $b;

                return self::num('If y = '.self::quad($a, $b, $c).", find dy/dx at x = {$x}.", $d, [$a * $x * $x + $b * $x + $c, 2 * $a * $x, $a * $x + $b], '', 'dy/dx = '.(2 * $a)."x + ({$b}); at x = {$x} it is {$d}.", 'medium');
            },
            function () {
                [$n, $x] = [self::r(3, 5), self::r(1, 2)];
                $slope = $n * $x ** ($n - 1);

                return self::num('Find the slope of the tangent to y = x'.self::sup($n)." at x = {$x}.", $slope, [$x ** $n, $n * $x ** $n, ($n - 1) * $x ** ($n - 1)], '', "dy/dx = {$n}x".self::sup($n - 1)." = {$slope} at x = {$x}.", 'medium');
            },
            function () {
                [$a, $b] = [self::r(2, 9), self::r(2, 9)];

                return self::q("d/dx ({$a} sin x + {$b} cos x) = ?", "{$a} cos x − {$b} sin x", ["{$a} cos x + {$b} sin x", "−{$a} cos x + {$b} sin x", "{$a} sin x − {$b} cos x"], 'd/dx sin x = cos x and d/dx cos x = −sin x.', 'medium');
            },
            function () {
                [$a, $b] = [self::r(2, 6), self::r(2, 6)];

                return self::q("d/dx (e^({$a}x) + x^{$b}) = ?", "{$a}e^({$a}x) + {$b}x^".($b - 1), ["e^({$a}x) + {$b}x^".($b - 1), "{$a}e^({$a}x) + x^".($b - 1), "{$a}xe^({$a}x) + {$b}x^{$b}"], 'Chain rule: d/dx e^(kx) = k e^(kx); power rule for xⁿ.', 'hard');
            },
            function () {
                [$a, $b] = [self::r(1, 3), self::r(-6, -1) * 3];
                // y = a x^3 + b x: stationary where 3a x^2 + b = 0
                $x2 = -$b / (3 * $a);
                if ($x2 !== floor($x2) || sqrt($x2) !== floor(sqrt($x2))) {
                    return null;
                }
                $x = (int) sqrt($x2);

                return self::num("y = {$a}x³ ".($b < 0 ? '− '.abs($b) : '+ '.$b).'x has a stationary point at which positive x?', $x, [$x2, $x + 1, $x * 2], '', 'dy/dx = '.(3 * $a).'x² '.($b < 0 ? '− '.abs($b) : '+ '.$b)." = 0 → x² = {$x2} → x = {$x}.", 'hard');
            },
        );

        $g['Mathematics|Integration'] = self::mix(
            function () {
                [$a, $k] = [self::r(1, 6), self::r(1, 5) * 2];
                $v = $a * $k * $k / 2;

                return self::num("Evaluate ∫₀^{$k} ".($a === 1 ? '' : $a).'x dx', $v, [$a * $k * $k, $a * $k, $v + $a], '', "∫{$a}x dx = {$a}x²/2; from 0 to {$k}: {$a}({$k}²)/2 = {$v}.", 'easy');
            },
            function () {
                [$a, $b, $k] = [self::r(1, 4) * 2, self::r(1, 6), self::r(1, 5)];
                $v = $a * $k * $k / 2 + $b * $k;

                return self::num("Evaluate ∫₀^{$k} ({$a}x + {$b}) dx", $v, [$a * $k * $k + $b * $k, $a * $k + $b, $v - $b * $k], '', "= [{$a}x²/2 + {$b}x]₀^{$k} = ".($a * $k * $k / 2).' + '.($b * $k)." = {$v}.", 'medium');
            },
            function () {
                $k = self::pick([3, 6, 9]);
                $v = $k ** 3 / 3;

                return self::num("Evaluate ∫₀^{$k} x² dx", $v, [$k ** 3, $k ** 2 / 2, 2 * $k], '', "∫x² dx = x³/3; from 0 to {$k}: {$k}³/3 = {$v}.", 'medium');
            },
            function () {
                [$a, $b] = [self::r(1, 4), self::r(5, 9)];
                $v = $b * $b - $a * $a;

                return self::num("Evaluate ∫_{$a}^{$b} 2x dx", $v, [$b * $b + $a * $a, 2 * ($b - $a), $b * $b], '', "∫2x dx = x²; {$b}² − {$a}² = {$v}.", 'medium');
            },
            function () {
                $n = self::r(2, 7);

                return self::q('∫ x'.self::sup($n).' dx = ?', 'x'.self::sup($n + 1).'/'.($n + 1).' + C', ['x'.self::sup($n + 1).' + C', $n.'x'.self::sup($n - 1).' + C', 'x'.self::sup($n - 1).'/'.($n - 1).' + C'], 'Power rule: ∫xⁿ dx = xⁿ⁺¹/(n+1) + C.', 'easy');
            },
            function () {
                $k = self::r(2, 6);

                return self::q("∫ (cos x + {$k}) dx = ?", "sin x + {$k}x + C", ["−sin x + {$k}x + C", 'sin x + C', "−sin x + {$k} + C"], '∫cos x dx = sin x; ∫k dx = kx.', 'hard');
            },
        );

        $g['Mathematics|Mean, Median & Mode'] = self::mix(
            function () {
                $n = self::pick([5, 6, 7]);
                $vals = array_map(fn () => self::r(3, 40), range(1, $n));
                $sum = array_sum($vals);
                $adj = ($n - $sum % $n) % $n;
                $vals[0] += $adj;
                $mean = array_sum($vals) / $n;

                return self::num('Find the mean of '.implode(', ', $vals).'.', $mean, [$mean + 1, array_sum($vals) / ($n - 1), self::medianOf($vals)], '', 'Mean = sum ÷ count = '.array_sum($vals)." ÷ {$n} = ".self::f($mean).'.', 'easy');
            },
            function () {
                $vals = array_map(fn () => self::r(5, 60), range(1, self::pick([5, 7])));
                $med = self::medianOf($vals);
                $sorted = $vals;
                sort($sorted);

                return self::num('Find the median of '.implode(', ', $vals).'.', $med, [$vals[intdiv(count($vals), 2)], array_sum($vals) / count($vals), $sorted[intdiv(count($vals), 2) + 1]], '', 'Arrange in order: '.implode(', ', $sorted).'; the middle value is '.self::f($med).'.', 'medium');
            },
            function () {
                $mode = self::r(4, 30);
                $vals = [$mode, $mode, $mode];
                while (count($vals) < 7) {
                    $v = self::r(4, 30);
                    if ($v !== $mode && count(array_keys($vals, $v)) < 2) {
                        $vals[] = $v;
                    }
                }
                shuffle($vals);
                $others = array_values(array_diff($vals, [$mode]));

                return self::q('Find the mode of '.implode(', ', $vals).'.', (string) $mode, [(string) $others[0], (string) $others[1], self::f(array_sum($vals) / 7)], "{$mode} appears most often (3 times).", 'easy');
            },
            function () {
                [$n, $mean] = [self::r(4, 9), self::r(10, 40)];
                $new = self::r(10, 60);
                $res = ($n * $mean + $new) / ($n + 1);
                if ($res !== floor($res)) {
                    return null;
                }

                return self::num("The mean of {$n} numbers is {$mean}. A new number {$new} is added. What is the new mean?", $res, [($mean + $new) / 2, $mean, $res + 1], '', "Total = {$n} × {$mean} + {$new} = ".($n * $mean + $new).'; ÷ '.($n + 1)." = {$res}.", 'hard');
            },
            function () {
                [$mean, $med] = [self::r(20, 40), self::r(20, 40)];
                $mode = 3 * $med - 2 * $mean;
                if ($mode <= 0) {
                    return null;
                }

                return self::num("For a moderately skewed distribution, mean = {$mean} and median = {$med}. Estimate the mode.", $mode, [3 * $mean - 2 * $med, 2 * $med - $mean, ($mean + $med) / 2], '', 'Mode = 3 median − 2 mean = '.(3 * $med).' − '.(2 * $mean)." = {$mode}.", 'hard');
            },
        );

        $g['Mathematics|Probability'] = self::mix(
            function () {
                [$r, $b, $gr] = [self::r(2, 9), self::r(2, 9), self::r(1, 7)];
                $col = self::pick([['red', $r], ['blue', $b], ['green', $gr]]);
                $t = $r + $b + $gr;

                return self::q("A bag has {$r} red, {$b} blue and {$gr} green balls. One ball is drawn at random. What is P({$col[0]})?", self::frac($col[1], $t), [self::frac($t - $col[1], $t), self::frac(1, 3), self::frac($col[1], $t - $col[1])], "P = {$col[1]}/{$t} = ".self::frac($col[1], $t).'.', 'easy');
            },
            function () {
                $s = self::r(2, 12);
                $ways = 6 - abs(7 - $s);

                return self::q("Two dice are thrown. What is the probability that the sum is {$s}?", self::frac($ways, 36), [self::frac($ways + 1, 36), self::frac($ways, 12), self::frac(1, 11)], "There are {$ways} favourable outcomes out of 36, so P = ".self::frac($ways, 36).'.', 'medium');
            },
            function () {
                $ev = self::pick([
                    ['a king', 4], ['a heart', 13], ['a red card', 26], ['a face card', 12], ['an ace of spades', 1], ['a black king', 2], ['a red face card', 6], ['a number card from 2 to 10', 36],
                ]);

                return self::q("One card is drawn from a well-shuffled deck of 52 cards. What is the probability of drawing {$ev[0]}?", self::frac($ev[1], 52), [self::frac($ev[1] + 1, 52), self::frac(52 - $ev[1], 52), self::frac($ev[1], 13)], "There are {$ev[1]} such cards: P = {$ev[1]}/52 = ".self::frac($ev[1], 52).'.', 'medium');
            },
            function () {
                $n = self::r(2, 4);
                $k = self::r(0, $n);
                $comb = fn ($n, $k) => $k === 0 || $k === $n ? 1 : intdiv(array_product(range($n - $k + 1, $n)), array_product(range(1, $k)));

                return self::q("A fair coin is tossed {$n} times. What is the probability of getting exactly {$k} heads?", self::frac($comb($n, $k), 2 ** $n), [self::frac(1, 2 ** $n), self::frac($k, $n), self::frac($comb($n, $k) + 1, 2 ** $n)], "C({$n},{$k}) = ".$comb($n, $k).' of '.(2 ** $n).' outcomes.', 'hard');
            },
            function () {
                $ev = self::pick([['an even number', 3], ['a prime number', 3], ['a number greater than 4', 2], ['a multiple of 3', 2], ['a number less than 3', 2], ['a 6', 1], ['a number from 1 to 6', 6]]);

                return self::q("A die is rolled once. What is the probability of getting {$ev[0]}?", self::frac($ev[1], 6), [self::frac($ev[1] + 1, 6), self::frac(6 - $ev[1], 6) === self::frac($ev[1], 6) ? '1/3' : self::frac(6 - $ev[1], 6), '0'], "{$ev[1]} favourable outcomes out of 6.", 'easy');
            },
            function () {
                $p = self::r(1, 9);

                return self::q("If P(E) = 0.{$p}, what is P(not E)?", '0.'.(10 - $p), ["0.{$p}", '1', '0'], 'P(not E) = 1 − P(E).', 'easy');
            },
        );

        $triples = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41], [12, 35, 37], [11, 60, 61]];
        $g['Mathematics|Identities'] = self::mix(
            function () use ($triples) {
                [$a, $b, $c] = self::pick($triples);

                return self::q("If sin θ = {$a}/{$c} (θ acute), find cos θ.", "{$b}/{$c}", ["{$a}/{$b}", "{$c}/{$b}", "{$b}/{$a}"], "cos θ = √(1 − sin²θ) = √(1 − {$a}²/{$c}²) = {$b}/{$c}.", 'medium');
            },
            function () use ($triples) {
                [$a, $b, $c] = self::pick($triples);

                return self::q("If tan θ = {$a}/{$b} (θ acute), find sec²θ.", ($c * $c).'/'.($b * $b), [($a * $a).'/'.($b * $b), ($c * $c).'/'.($a * $a), "{$c}/{$b}"], "sec²θ = 1 + tan²θ = 1 + {$a}²/{$b}² = ".($c * $c).'/'.($b * $b).'.', 'hard');
            },
            function () use ($triples) {
                [$a, $b, $c] = self::pick($triples);

                return self::q("If cos θ = {$b}/{$c} (θ acute), find tan θ.", "{$a}/{$b}", ["{$b}/{$a}", "{$a}/{$c}", "{$c}/{$a}"], "sin θ = {$a}/{$c}, so tan θ = sin θ / cos θ = {$a}/{$b}.", 'medium');
            },
            function () {
                $k = self::r(2, 9);
                $e = self::pick([
                    ["{$k}(sin²θ + cos²θ)", (string) $k, 'sin²θ + cos²θ = 1'],
                    ["{$k}(sec²θ − tan²θ)", (string) $k, 'sec²θ − tan²θ = 1'],
                    ["{$k}(cosec²θ − cot²θ)", (string) $k, 'cosec²θ − cot²θ = 1'],
                    ["(1 − sin²θ)·sec²θ + {$k}", (string) ($k + 1), '(1 − sin²θ) = cos²θ and cos²θ·sec²θ = 1'],
                ]);

                return self::num("Simplify: {$e[0]}", (float) $e[1], [(float) $e[1] - 1, (float) $e[1] * 2, 0], '', "Use {$e[2]}.", 'easy');
            },
            function () use ($triples) {
                [$a, $b, $c] = self::pick($triples);

                return self::q("If sin θ = {$a}/{$c} (θ acute), find cosec θ + cot θ.", self::frac($c + $b, $a), [self::frac($c - $b, $a), self::frac($a + $b, $c), self::frac($c + $a, $b)], "cosec θ = {$c}/{$a}, cot θ = {$b}/{$a}; sum = ".($c + $b)."/{$a}.", 'hard');
            },
        );

        $std = ['sin 0°' => '0', 'sin 30°' => '1/2', 'sin 45°' => '1/√2', 'sin 60°' => '√3/2', 'sin 90°' => '1', 'cos 0°' => '1', 'cos 30°' => '√3/2', 'cos 45°' => '1/√2', 'cos 60°' => '1/2', 'cos 90°' => '0', 'tan 0°' => '0', 'tan 30°' => '1/√3', 'tan 45°' => '1', 'tan 60°' => '√3'];
        $g['Mathematics|Trigonometric Ratios'] = self::mix(
            function () use ($std) {
                $k = array_rand($std);
                $others = array_values(array_unique(array_diff($std, [$std[$k]])));
                shuffle($others);

                return self::q("What is the value of {$k}?", $std[$k], array_slice($others, 0, 3), "{$k} = {$std[$k]} (standard value).", 'easy');
            },
            function () use ($triples) {
                [$a, $b, $c] = self::pick($triples);
                $r = self::pick([['sin', "{$a}/{$c}"], ['cos', "{$b}/{$c}"], ['tan', "{$a}/{$b}"]]);
                $all = ["{$a}/{$c}", "{$b}/{$c}", "{$a}/{$b}", "{$b}/{$a}", "{$c}/{$a}"];

                return self::q("In a right triangle, the side opposite θ is {$a}, the adjacent side is {$b} and the hypotenuse is {$c}. Find {$r[0]} θ.", $r[1], array_slice(array_values(array_diff($all, [$r[1]])), 0, 3), 'sin = opposite/hypotenuse, cos = adjacent/hypotenuse, tan = opposite/adjacent.', 'easy');
            },
            function () {
                $e = self::pick([
                    ['2 sin 30° cos 30°', '√3/2', ['1/2', '√3', '1']],
                    ['sin 30° + cos 60°', '1', ['1/2', '√3/2', '0']],
                    ['tan 45° + sin 90°', '2', ['1', '0', '√3']],
                    ['sin²60° + cos²60°', '1', ['3/4', '1/4', '2']],
                    ['2 tan 45° − sin 90°', '1', ['0', '2', '3']],
                    ['cos 0° + sin 0°', '1', ['0', '2', '1/2']],
                    ['tan 60° × tan 30°', '1', ['√3', '1/√3', '3']],
                    ['sin 60° cos 30° + sin 30° cos 60°', '1', ['1/2', '√3/2', '3/4']],
                    ['4 sin²30°', '1', ['2', '1/2', '4']],
                    ['3 tan²30°', '1', ['3', '1/3', '√3']],
                    ['cos²45° − sin²45°', '0', ['1', '1/2', '−1']],
                    ['2 cos²60° − 1', '−1/2', ['1/2', '0', '−1']],
                    ['sin 90° − cos 90°', '1', ['0', '−1', '2']],
                    ['tan²60° + 1', '4', ['2', '3', '√3 + 1']],
                ]);

                return self::q("Find the value of {$e[0]}.", $e[1], $e[2], 'Substitute the standard values and simplify.', 'medium');
            },
            function () {
                $h = self::pick([10, 20, 30, 40, 50]);
                $ang = self::pick([[45, 1, $h], [30, '1/√3', null], [60, '√3', null]]);
                if ($ang[0] === 45) {
                    return self::num("A tower is {$h} m tall. From a point on the ground, the angle of elevation of its top is 45°. How far is the point from the foot of the tower?", $h, [$h * 2, $h / 2, $h * 1.73], ' m', "tan 45° = 1 = {$h}/d, so d = {$h} m.", 'hard');
                }

                return self::q("A tower is {$h} m tall. The angle of elevation of its top from a point on the ground is {$ang[0]}°. How far is the point from the foot of the tower?", $ang[0] === 30 ? "{$h}√3 m" : self::f($h / 1.7320508, 2).' m (= '.$h.'/√3)', [$ang[0] === 30 ? self::f($h / 1.7320508, 2).' m' : "{$h}√3 m", ($h * 2).' m', ($h / 2).' m'], "d = h / tan {$ang[0]}°.", 'hard');
            },
        );

        /* ---------------------------------------------------- Physics */
        $g['Physics|Ohm\'s Law'] = $ohm = self::mix(
            function () {
                [$i, $r] = [self::r(1, 9) / (self::pick([1, 2])), self::r(2, 30)];

                return self::num('A current of '.self::f($i)." A flows through a {$r} Ω resistor. What is the potential difference across it?", $i * $r, [$r / $i, $i + $r, $i * $r * 2], ' V', 'V = IR = '.self::f($i)." × {$r} = ".self::f($i * $r).' V.', 'easy');
            },
            function () {
                [$v, $r] = [self::pick([6, 9, 12, 24, 220, 230]), self::pick([2, 3, 4, 6, 10, 12, 20])];

                return self::num("A {$v} V supply is connected across a {$r} Ω resistor. What current flows?", $v / $r, [$v * $r, $r / $v, $v / $r * 2], ' A', "I = V/R = {$v}/{$r} = ".self::f($v / $r).' A.', 'easy');
            },
            function () {
                [$v, $i] = [self::pick([6, 12, 24, 36, 120, 220]), self::pick([0.5, 1, 2, 3, 4])];

                return self::num("When {$v} V is applied across a conductor, a current of ".self::f($i).' A flows. What is its resistance?', $v / $i, [$v * $i, $i / $v, $v / $i / 2], ' Ω', "R = V/I = {$v}/".self::f($i).' = '.self::f($v / $i).' Ω.', 'medium');
            },
            function () {
                [$v, $r] = [self::pick([6, 12, 24, 220]), self::pick([2, 4, 6, 10, 20, 40])];

                return self::num("A {$r} Ω resistor is connected to a {$v} V supply. What power does it use?", $v * $v / $r, [$v * $r, $v / $r, $v * $v * $r], ' W', "P = V²/R = {$v}²/{$r} = ".self::f($v * $v / $r).' W.', 'medium');
            },
            function () {
                [$i, $r, $t] = [self::r(1, 5), self::r(2, 10), self::pick([10, 30, 60, 120])];

                return self::num("A current of {$i} A flows through a {$r} Ω resistor for {$t} s. How much heat is produced?", $i * $i * $r * $t, [$i * $r * $t, $i * $i * $r, $i * $r * $r * $t], ' J', "H = I²Rt = {$i}² × {$r} × {$t} = ".($i * $i * $r * $t).' J.', 'hard');
            },
            function () {
                $f = self::pick([2, 3, 4]);

                return self::q("The voltage across a resistor is made {$f} times. What happens to the current (resistance constant)?", "It becomes {$f} times", ["It becomes 1/{$f}", 'It stays the same', 'It becomes '.($f * $f).' times'], 'By Ohm\'s law I = V/R, so I ∝ V.', 'easy');
            },
        );

        $g['Physics|Resistor Networks'] = $networks = self::mix(
            function () {
                $rs = array_map(fn () => self::r(2, 20), range(1, self::pick([2, 3])));

                return self::num('Resistors of '.implode(' Ω, ', $rs).' Ω are connected in series. What is the equivalent resistance?', array_sum($rs), [array_product($rs) / array_sum($rs), array_sum($rs) / count($rs), array_sum($rs) + 1], ' Ω', 'In series, R = '.implode(' + ', $rs).' = '.array_sum($rs).' Ω.', 'easy');
            },
            function () {
                [$a, $b] = self::pick([[2, 2], [3, 6], [4, 12], [6, 12], [10, 15], [12, 24], [20, 30], [4, 4], [6, 3], [12, 6], [8, 8], [20, 5], [30, 60], [10, 40]]);
                $p = $a * $b / ($a + $b);

                return self::num("Two resistors of {$a} Ω and {$b} Ω are connected in parallel. What is the equivalent resistance?", $p, [$a + $b, ($a + $b) / 2, abs($a - $b) ?: $a * 2], ' Ω', 'R = (R₁R₂)/(R₁ + R₂) = '.($a * $b).'/'.($a + $b).' = '.self::f($p).' Ω.', 'medium');
            },
            function () {
                $r = self::pick([2, 3, 4, 6, 8, 9, 12]);
                $n = self::r(2, 4);

                return self::num("{$n} identical resistors of {$r} Ω each are connected in parallel. What is the equivalent resistance?", $r / $n, [$r * $n, $r, $r / ($n + 1)], ' Ω', "For n equal resistors in parallel, R = r/n = {$r}/{$n} = ".self::f($r / $n).' Ω.', 'easy');
            },
            function () {
                [$a, $b] = self::pick([[3, 6], [4, 12], [6, 12], [12, 24], [20, 30], [6, 3], [10, 40]]);
                $s = self::r(2, 10);
                $eq = $s + $a * $b / ($a + $b);

                return self::num("A {$s} Ω resistor is in series with a parallel pair of {$a} Ω and {$b} Ω. Find the total resistance.", $eq, [$s + $a + $b, $a * $b / ($a + $b), ($s + $a) * $b / ($s + $a + $b)], ' Ω', 'Parallel part = '.self::f($a * $b / ($a + $b))." Ω; plus {$s} Ω = ".self::f($eq).' Ω.', 'hard');
            },
            function () {
                $rs = [self::pick([2, 4, 6]), self::pick([3, 5, 7]), self::pick([1, 2, 3])];
                $v = self::pick([12, 24, 36]);
                $rt = array_sum($rs);

                return self::num('Resistors of '.implode(' Ω, ', $rs)." Ω are in series with a {$v} V battery. What current flows?", $v / $rt, [$v * $rt, $v / $rs[0], $rt / $v], ' A', "R = {$rt} Ω; I = {$v}/{$rt} = ".self::f($v / $rt).' A.', 'medium');
            },
            function () {
                [$a, $b] = self::pick([[3, 6], [6, 12], [4, 4], [12, 6], [10, 10], [20, 5]]);
                $v = self::pick([6, 12, 24]);

                return self::num("A {$v} V battery is connected across {$a} Ω and {$b} Ω resistors in parallel. What total current is drawn?", $v / $a + $v / $b, [$v / ($a + $b), $v / $a, $v * ($a + $b)], ' A', "I = {$v}/{$a} + {$v}/{$b} = ".self::f($v / $a + $v / $b).' A.', 'hard');
            },
        );

        $g['Physics|Motion in a Straight Line'] = $kin = self::mix(
            function () {
                [$u, $a, $t] = [self::r(0, 20), self::r(1, 6), self::r(2, 10)];

                return self::num("A body starts with {$u} m/s and accelerates at {$a} m/s² for {$t} s. What is its final velocity?", $u + $a * $t, [$a * $t, $u + $a, $u * $t], ' m/s', "v = u + at = {$u} + {$a}×{$t} = ".($u + $a * $t).' m/s.', 'easy');
            },
            function () {
                [$u, $a, $t] = [self::r(0, 10), self::r(1, 4) * 2, self::r(2, 8)];
                $s = $u * $t + $a * $t * $t / 2;

                return self::num("A car moving at {$u} m/s accelerates uniformly at {$a} m/s² for {$t} s. How far does it travel in that time?", $s, [$u * $t + $a * $t * $t, $u * $t, $a * $t * $t / 2], ' m', 's = ut + ½at² = '.($u * $t).' + '.($a * $t * $t / 2)." = {$s} m.", 'medium');
            },
            function () {
                [$u, $a] = [self::pick([10, 20, 30, 40]), self::pick([2, 4, 5])];
                $s = $u * $u / (2 * $a);

                return self::num("A car moving at {$u} m/s brakes with a deceleration of {$a} m/s². What distance does it cover before stopping?", $s, [$u * $u / $a, $u / $a, $u * $u / (4 * $a)], ' m', "v² = u² − 2as → s = u²/2a = {$u}²/".(2 * $a).' = '.self::f($s).' m.', 'hard');
            },
            function () {
                [$v, $t] = [self::pick([10, 20, 30, 40]), self::r(2, 10)];

                return self::num("A ball dropped from rest reaches {$v} m/s after falling. Taking g = 10 m/s², how long did it fall?", $v / 10, [$v / 5, $v * 10, $v / 20], ' s', "v = gt → t = {$v}/10 = ".self::f($v / 10).' s.', 'easy');
            },
            function () {
                $t = self::r(1, 6);

                return self::num("A stone is dropped from rest. How far does it fall in {$t} s? (g = 10 m/s²)", 5 * $t * $t, [10 * $t * $t, 10 * $t, 5 * $t], ' m', "s = ½gt² = 5 × {$t}² = ".(5 * $t * $t).' m.', 'medium');
            },
            function () {
                [$u, $v, $t] = [self::r(0, 10), self::r(12, 40), self::r(2, 8)];

                return self::num("A body's velocity changes from {$u} m/s to {$v} m/s in {$t} s. What is its acceleration?", ($v - $u) / $t, [($v + $u) / $t, $v / $t, ($v - $u) * $t], ' m/s²', 'a = (v − u)/t = '.($v - $u)."/{$t} = ".self::f(($v - $u) / $t).' m/s².', 'easy');
            },
            function () {
                $u = self::pick([10, 20, 30, 40, 50]);

                return self::num("A ball is thrown straight up at {$u} m/s. What maximum height does it reach? (g = 10 m/s²)", $u * $u / 20, [$u * $u / 10, $u / 10, $u * 2], ' m', "H = u²/2g = {$u}²/20 = ".($u * $u / 20).' m.', 'medium');
            },
        );

        $g['Physics|Projectile Motion'] = self::mix(
            function () {
                $h = self::pick([5, 20, 45, 80, 125, 180]);
                $t = sqrt(2 * $h / 10);

                return self::num("A ball is thrown horizontally from a height of {$h} m. How long does it take to reach the ground? (g = 10 m/s²)", $t, [$t * 2, $h / 10, $t + 1], ' s', 'h = ½gt² → t = √(2h/g) = √('.(2 * $h).'/10) = '.self::f($t).' s.', 'easy');
            },
            function () {
                $h = self::pick([5, 20, 45, 80, 125]);
                $u = self::pick([5, 10, 15, 20, 25]);
                $t = sqrt(2 * $h / 10);

                return self::num("A stone is thrown horizontally at {$u} m/s from a cliff {$h} m high. How far from the base does it land? (g = 10 m/s²)", $u * $t, [$u * $t * 2, $h, $u * $t / 2], ' m', 't = √(2h/g) = '.self::f($t)." s; x = ut = {$u} × ".self::f($t).' = '.self::f($u * $t).' m.', 'medium');
            },
            function () {
                $u = self::pick([10, 20, 30, 40, 50]);

                return self::num("A projectile is launched at {$u} m/s at 45° to the horizontal. What is its horizontal range? (g = 10 m/s²)", $u * $u / 10, [$u * $u / 20, $u * $u / 5, $u * 2], ' m', "R = u² sin 2θ / g = {$u}² × 1/10 = ".($u * $u / 10).' m.', 'medium');
            },
            function () {
                $u = self::pick([10, 20, 30, 40, 50, 60]);

                return self::num("A projectile is launched at {$u} m/s at 30° above the horizontal. What is its time of flight? (g = 10 m/s²)", $u / 10, [$u / 5, $u / 20, $u * 1.73 / 10], ' s', "T = 2u sin θ / g = 2 × {$u} × ½ / 10 = ".self::f($u / 10).' s.', 'medium');
            },
            function () {
                $u = self::pick([20, 40, 60]);

                return self::num("A projectile is launched at {$u} m/s at 30° above the horizontal. What is its maximum height? (g = 10 m/s²)", $u * $u / 80, [$u * $u / 20, $u * $u / 40, $u / 4], ' m', "H = u² sin²θ / 2g = {$u}² × ¼ / 20 = ".self::f($u * $u / 80).' m.', 'hard');
            },
            function () {
                $a = self::pick([15, 20, 25, 30, 35, 40]);

                return self::num("A projectile at {$a}° to the horizontal has range R. At what other angle (same speed) is the range the same?", 90 - $a, [$a * 2, 180 - $a, 45], '°', 'Complementary angles give the same range: θ and 90° − θ.', 'hard');
            },
            function () {
                return self::facts([
                    ['At the highest point of a projectile\'s path, its velocity is', 'Horizontal (u cos θ)', 'Zero', 'Vertical', 'Maximum', 'The vertical component is zero at the top; the horizontal component stays u cos θ.', 'medium'],
                    ['For maximum range on level ground, a projectile should be launched at', '45°', '30°', '60°', '90°', 'R = u² sin 2θ / g is largest when sin 2θ = 1, i.e. θ = 45°.', 'easy'],
                    ['The path of a projectile (no air resistance) is a', 'Parabola', 'Circle', 'Straight line', 'Hyperbola', 'y = x tan θ − gx²/(2u² cos²θ) is a parabola.', 'easy'],
                    ['During projectile motion (no air resistance), which quantity stays constant?', 'Horizontal velocity', 'Vertical velocity', 'Speed', 'Kinetic energy', 'No horizontal force acts, so the horizontal velocity is constant.', 'medium'],
                ])(self::r(0, 3));
            },
        );

        $g['Physics|Friction'] = self::mix(
            function () {
                [$mu, $m] = [self::pick([0.1, 0.2, 0.25, 0.3, 0.4, 0.5]), self::r(2, 20)];

                return self::num("A {$m} kg block rests on a floor with μ = {$mu}. What is the maximum friction force? (g = 10 m/s²)", $mu * $m * 10, [$mu * $m, $m * 10, $mu * $m * 10 * 2], ' N', "f = μmg = {$mu} × {$m} × 10 = ".self::f($mu * $m * 10).' N.', 'easy');
            },
            function () {
                [$mu, $m] = [self::pick([0.1, 0.2, 0.25, 0.3]), self::pick([2, 4, 5, 10])];
                $f = self::r(3, 8) * $m;
                $a = ($f - $mu * $m * 10) / $m;
                if ($a <= 0) {
                    return null;
                }

                return self::num("A {$f} N horizontal force pulls a {$m} kg block on a surface with μ = {$mu}. What is the acceleration? (g = 10 m/s²)", $a, [$f / $m, ($f + $mu * $m * 10) / $m, $a + 1], ' m/s²', "a = (F − μmg)/m = ({$f} − ".self::f($mu * $m * 10).")/{$m} = ".self::f($a).' m/s².', 'medium');
            },
            function () {
                [$mu, $u] = [self::pick([0.2, 0.25, 0.4, 0.5]), self::pick([5, 10, 20])];

                return self::num("A block sliding at {$u} m/s on a rough floor (μ = {$mu}) comes to rest. How far does it slide? (g = 10 m/s²)", $u * $u / (2 * $mu * 10), [$u * $u / ($mu * 10), $u / ($mu * 10), $u * $u / 20], ' m', 'Deceleration = μg = '.self::f($mu * 10).' m/s²; s = u²/2a = '.self::f($u * $u / (2 * $mu * 10)).' m.', 'hard');
            },
            function () {
                [$f, $n] = [self::r(2, 30), self::pick([20, 40, 50, 100])];

                return self::num("A friction force of {$f} N acts when the normal reaction is {$n} N. What is the coefficient of friction?", $f / $n, [$n / $f, $f / $n * 10, $f / $n / 2], '', "μ = f/N = {$f}/{$n} = ".self::f($f / $n, 3).'.', 'medium');
            },
            function () {
                $ang = self::pick([[30, '1/√3', '0.58'], [45, '1', '1']]);

                return self::q("A block just begins to slide when an incline is raised to {$ang[0]}°. What is the coefficient of static friction?", "tan {$ang[0]}° = {$ang[1]}", ["sin {$ang[0]}°", "cos {$ang[0]}°", '0'], 'At the angle of repose, μs = tan θ.', 'hard');
            },
            function () {
                return self::facts([
                    ['Which is usually the largest?', 'Static (limiting) friction', 'Kinetic friction', 'Rolling friction', 'All are equal', 'Limiting static friction is greater than kinetic friction, which is greater than rolling friction.', 'easy'],
                    ['Friction always acts', 'Opposite to relative motion (or its tendency)', 'Along the motion', 'Perpendicular to the surface', 'Upward', 'Friction opposes relative motion between surfaces.', 'easy'],
                    ['Ball bearings reduce friction because they', 'Replace sliding friction with rolling friction', 'Increase the normal force', 'Make surfaces rougher', 'Remove gravity', 'Rolling friction is much smaller than sliding friction.', 'easy'],
                    ['The coefficient of friction depends mainly on', 'The nature of the two surfaces', 'The area of contact', 'The speed of the body', 'The colour of the surfaces', 'μ depends on the materials and the roughness, not on the area of contact.', 'medium'],
                ])(self::r(0, 3));
            },
        );

        $g['Physics|Newton\'s Laws'] = $newton = self::mix(
            function () {
                [$m, $a] = [self::r(2, 50), self::r(1, 10)];

                return self::num("What net force gives a {$m} kg body an acceleration of {$a} m/s²?", $m * $a, [$m / $a, $m + $a, $m * $a * 10], ' N', "F = ma = {$m} × {$a} = ".($m * $a).' N.', 'easy');
            },
            function () {
                [$f, $m] = [self::r(2, 12) * 10, self::pick([2, 4, 5, 10, 20])];

                return self::num("A net force of {$f} N acts on a {$m} kg mass. What is its acceleration?", $f / $m, [$f * $m, $m / $f, $f / $m / 2], ' m/s²', "a = F/m = {$f}/{$m} = ".self::f($f / $m).' m/s².', 'easy');
            },
            function () {
                [$m, $u, $v, $t] = [self::r(1, 10), self::r(0, 10), self::r(12, 30), self::pick([2, 4, 5])];

                return self::num("A {$m} kg body speeds up from {$u} m/s to {$v} m/s in {$t} s. What net force acts on it?", $m * ($v - $u) / $t, [$m * $v / $t, $m * ($v - $u), $m * ($v + $u) / $t], ' N', "F = m(v − u)/t = {$m} × ".($v - $u)."/{$t} = ".self::f($m * ($v - $u) / $t).' N.', 'medium');
            },
            function () {
                [$m1, $m2, $f] = [self::r(1, 6), self::r(1, 6), self::r(2, 8) * 6];
                $a = $f / ($m1 + $m2);

                return self::num("Blocks of {$m1} kg and {$m2} kg touch on a smooth floor. A {$f} N force pushes the {$m1} kg block. What is the force between the blocks?", $m2 * $a, [$m1 * $a, $f, $f / 2], ' N', "a = {$f}/".($m1 + $m2).' = '.self::f($a)." m/s²; contact force = {$m2} × ".self::f($a).' = '.self::f($m2 * $a).' N.', 'hard');
            },
            function () {
                [$m, $a] = [self::pick([40, 50, 60, 70]), self::pick([2, 3, 5])];
                $dir = self::pick(['upward', 'downward']);
                $n = $dir === 'upward' ? $m * (10 + $a) : $m * (10 - $a);

                return self::num("A {$m} kg person stands in a lift accelerating {$dir} at {$a} m/s². What does the weighing scale read (in newtons)? (g = 10 m/s²)", $n, [$m * 10, $dir === 'upward' ? $m * (10 - $a) : $m * (10 + $a), $m * $a], ' N', 'N = m(g '.($dir === 'upward' ? '+' : '−')." a) = {$m} × ".($dir === 'upward' ? 10 + $a : 10 - $a)." = {$n} N.", 'hard');
            },
            function () {
                [$m, $v] = [self::r(2, 20), self::r(2, 15)];

                return self::num("What is the momentum of a {$m} kg body moving at {$v} m/s?", $m * $v, [$m * $v * $v / 2, $m + $v, $m / $v], ' kg·m/s', "p = mv = {$m} × {$v} = ".($m * $v).' kg·m/s.', 'easy');
            },
            function () {
                [$mg, $mb, $vb] = [self::pick([2, 4, 5, 10]), self::pick([0.01, 0.02, 0.05]), self::pick([100, 200, 400, 500])];

                return self::num('A '.self::f($mg).' kg gun fires a '.self::f($mb)." kg bullet at {$vb} m/s. What is the recoil speed of the gun?", $mb * $vb / $mg, [$mg * $vb / $mb, $mb * $vb, $vb / $mg], ' m/s', 'Momentum is conserved: V = mv/M = '.self::f($mb * $vb).'/'.self::f($mg).' = '.self::f($mb * $vb / $mg).' m/s.', 'medium');
            },
        );

        $g['Physics|Power'] = self::mix(
            function () {
                [$w, $t] = [self::r(2, 50) * 100, self::pick([5, 10, 20, 25, 50])];

                return self::num("A machine does {$w} J of work in {$t} s. What is its power?", $w / $t, [$w * $t, $t / $w, $w / $t / 2], ' W', "P = W/t = {$w}/{$t} = ".self::f($w / $t).' W.', 'easy');
            },
            function () {
                [$f, $v] = [self::r(2, 20) * 50, self::r(2, 20)];

                return self::num("An engine pulls with a force of {$f} N at a steady {$v} m/s. What power does it deliver?", $f * $v, [$f / $v, $f + $v, $f * $v / 2], ' W', "P = Fv = {$f} × {$v} = ".($f * $v).' W.', 'medium');
            },
            function () {
                [$m, $h, $t] = [self::pick([20, 40, 50, 60, 80]), self::pick([3, 5, 6, 10]), self::pick([5, 10, 12, 15, 20])];

                return self::num("A {$m} kg person climbs {$h} m of stairs in {$t} s. What average power is used? (g = 10 m/s²)", $m * 10 * $h / $t, [$m * $h / $t, $m * 10 * $h, $m * 10 * $h * $t], ' W', "P = mgh/t = {$m} × 10 × {$h}/{$t} = ".self::f($m * 10 * $h / $t).' W.', 'medium');
            },
            function () {
                [$p, $h] = [self::pick([100, 200, 500, 1000, 1500, 2000]), self::pick([2, 3, 4, 5, 6, 10])];

                return self::num("A {$p} W appliance runs for {$h} hours. How much energy does it use (in kWh)?", $p * $h / 1000, [$p * $h, $p / 1000, $p * $h / 100], ' kWh', 'E = P × t = '.self::f($p / 1000)." kW × {$h} h = ".self::f($p * $h / 1000).' kWh.', 'easy');
            },
            function () {
                [$in, $eff] = [self::pick([500, 1000, 2000, 4000]), self::pick([40, 50, 60, 75, 80, 90])];

                return self::num("A motor takes {$in} W and is {$eff}% efficient. What is its useful output power?", $in * $eff / 100, [$in * (100 - $eff) / 100, $in, $in * $eff], ' W', "Output = {$eff}% of {$in} W = ".self::f($in * $eff / 100).' W.', 'medium');
            },
            function () {
                $hp = self::r(1, 10);

                return self::num("How many watts is {$hp} horsepower? (1 hp = 746 W)", $hp * 746, [$hp * 1000, $hp * 736, $hp * 7.46], ' W', "{$hp} × 746 = ".($hp * 746).' W.', 'easy');
            },
            function () {
                [$m, $v, $t] = [self::pick([500, 1000, 1200]), self::pick([10, 20]), self::pick([5, 10, 20])];

                return self::num("A {$m} kg car speeds up from rest to {$v} m/s in {$t} s. What average power does the engine supply (ignore losses)?", $m * $v * $v / 2 / $t, [$m * $v / $t, $m * $v * $v / $t, $m * $v * $v / 2], ' W', 'KE gained = ½mv² = '.self::f($m * $v * $v / 2).' J; P = KE/t = '.self::f($m * $v * $v / 2 / $t).' W.', 'hard');
            },
        );

        $g['Physics|Work–Energy Theorem'] = $energy = self::mix(
            function () {
                [$f, $s] = [self::r(2, 50), self::r(2, 20)];

                return self::num("A force of {$f} N moves a body {$s} m in its own direction. How much work is done?", $f * $s, [$f / $s, $f + $s, $f * $s / 2], ' J', "W = Fs = {$f} × {$s} = ".($f * $s).' J.', 'easy');
            },
            function () {
                [$m, $v] = [self::pick([1, 2, 4, 5, 10, 20, 50]), self::r(2, 12)];

                return self::num("What is the kinetic energy of a {$m} kg body moving at {$v} m/s?", $m * $v * $v / 2, [$m * $v * $v, $m * $v, $m * $v / 2], ' J', "KE = ½mv² = ½ × {$m} × {$v}² = ".self::f($m * $v * $v / 2).' J.', 'easy');
            },
            function () {
                [$m, $u, $v] = [self::pick([2, 4, 5, 10]), self::r(1, 6), self::r(7, 15)];

                return self::num("A {$m} kg body speeds up from {$u} m/s to {$v} m/s. How much work is done on it?", $m * ($v * $v - $u * $u) / 2, [$m * ($v - $u) * ($v - $u) / 2, $m * $v * $v / 2, $m * ($v - $u)], ' J', "W = ΔKE = ½m(v² − u²) = ½ × {$m} × (".($v * $v).' − '.($u * $u).') = '.self::f($m * ($v * $v - $u * $u) / 2).' J.', 'medium');
            },
            function () {
                [$m, $h] = [self::r(1, 20), self::r(2, 30)];

                return self::num("How much potential energy does a {$m} kg mass gain when lifted {$h} m? (g = 10 m/s²)", $m * 10 * $h, [$m * $h, $m * 10 * $h / 2, $m * 10 + $h], ' J', "PE = mgh = {$m} × 10 × {$h} = ".($m * 10 * $h).' J.', 'easy');
            },
            function () {
                $h = self::pick([5, 20, 45, 80, 125]);
                $v = sqrt(20 * $h);

                return self::num("A ball is dropped from {$h} m. Ignoring air resistance, what is its speed just before hitting the ground? (g = 10 m/s²)", $v, [20 * $h, $v / 2, 10 * $h], ' m/s', 'mgh = ½mv² → v = √(2gh) = √('.(20 * $h).') = '.self::f($v).' m/s.', 'medium');
            },
            function () {
                [$f, $s, $ang] = [self::r(2, 20) * 5, self::r(2, 10), self::pick([[60, 0.5], [0, 1], [90, 0]])];

                return self::num("A force of {$f} N acts at {$ang[0]}° to the direction of motion over {$s} m. How much work does it do?", $f * $s * $ang[1], [$f * $s, $f * $s / 2 === $f * $s * $ang[1] ? $f * $s * 2 : $f * $s / 2, $f * $s * $ang[1] === 0 ? $f : 0], ' J', "W = Fs cos θ = {$f} × {$s} × cos {$ang[0]}° = ".self::f($f * $s * $ang[1]).' J.', 'hard');
            },
            function () {
                [$k, $x] = [self::pick([100, 200, 400, 500, 800]), self::pick([0.05, 0.1, 0.2])];

                return self::num("A spring of constant {$k} N/m is stretched by ".self::f($x).' m. How much energy is stored?', $k * $x * $x / 2, [$k * $x, $k * $x * $x, $k * $x / 2], ' J', "U = ½kx² = ½ × {$k} × ".self::f($x).'² = '.self::f($k * $x * $x / 2, 3).' J.', 'hard', 3);
            },
        );

        /* ---------------------------------------------------- Chemistry */
        $masses = ['H₂O' => 18, 'CO₂' => 44, 'NH₃' => 17, 'CH₄' => 16, 'NaCl' => 58.5, 'CaCO₃' => 100, 'H₂SO₄' => 98, 'HNO₃' => 63, 'NaOH' => 40, 'KOH' => 56, 'C₆H₁₂O₆' => 180, 'C₂H₅OH' => 46, 'MgO' => 40, 'Al₂O₃' => 102, 'CaO' => 56, 'HCl' => 36.5, 'SO₂' => 64, 'O₂' => 32, 'N₂' => 28, 'Na₂CO₃' => 106, 'KCl' => 74.5, 'MgCl₂' => 95, 'Fe₂O₃' => 160, 'CO' => 28, 'NO₂' => 46, 'C₂H₆' => 30, 'C₃H₈' => 44, 'NaHCO₃' => 84, 'CaCl₂' => 111, 'H₂O₂' => 34, 'SO₃' => 80, 'Ca(OH)₂' => 74];
        $g['Chemistry|Molar Mass'] = $molar = self::mix(
            function () use ($masses) {
                $f = array_rand($masses);
                $m = $masses[$f];

                return self::num("What is the molar mass of {$f}? (H = 1, C = 12, N = 14, O = 16, Na = 23, Mg = 24, Al = 27, S = 32, Cl = 35.5, K = 39, Ca = 40, Fe = 56)", $m, [$m + 16, $m - 1, $m * 2], ' g/mol', "Add the atomic masses of all atoms in {$f}: {$m} g/mol.", 'easy');
            },
            function () use ($masses) {
                $f = array_rand($masses);
                $n = self::pick([0.5, 2, 3, 4, 5, 0.25]);
                $mass = $masses[$f] * $n;

                return self::num('How many moles are present in '.self::f($mass)." g of {$f}? (molar mass = {$masses[$f]} g/mol)", $n, [$mass * $masses[$f], 1 / $n, $n * 2], ' mol', 'n = mass/M = '.self::f($mass)."/{$masses[$f]} = ".self::f($n).' mol.', 'medium');
            },
            function () use ($masses) {
                $f = array_rand($masses);
                $n = self::pick([0.1, 0.2, 0.5, 1.5, 2, 2.5]);

                return self::num('What is the mass of '.self::f($n)." mol of {$f}? (molar mass = {$masses[$f]} g/mol)", $n * $masses[$f], [$masses[$f] / $n, $masses[$f], $n * $masses[$f] * 2], ' g', 'm = n × M = '.self::f($n)." × {$masses[$f]} = ".self::f($n * $masses[$f]).' g.', 'medium');
            },
            function () {
                $n = self::pick([0.5, 2, 3, 0.25, 1.5]);

                return self::q('How many molecules are in '.self::f($n).' mol of a gas? (Nₐ = 6.022 × 10²³)', self::f($n * 6.022, 4).' × 10²³', [self::f(6.022 / $n, 4).' × 10²³', '6.022 × 10²³', self::f($n * 6.022, 4).' × 10²²'], 'Molecules = n × Nₐ.', 'medium');
            },
            function () {
                $v = self::pick([11.2, 22.4, 44.8, 5.6, 67.2]);

                return self::num('How many moles of an ideal gas occupy '.self::f($v).' L at STP? (molar volume = 22.4 L)', $v / 22.4, [$v * 22.4, 22.4 / $v, $v / 11.2], ' mol', 'n = V/22.4 = '.self::f($v).'/22.4 = '.self::f($v / 22.4).' mol.', 'hard');
            },
            function () use ($masses) {
                $f = self::pick(['H₂O' => 'H₂O', 'CO₂' => 'CO₂', 'NaOH' => 'NaOH', 'CaCO₃' => 'CaCO₃', 'H₂SO₄' => 'H₂SO₄', 'NH₃' => 'NH₃', 'C₆H₁₂O₆' => 'C₆H₁₂O₆', 'MgO' => 'MgO']);
                $o = ['H₂O' => 16, 'CO₂' => 32, 'NaOH' => 16, 'CaCO₃' => 48, 'H₂SO₄' => 64, 'NH₃' => 0, 'C₆H₁₂O₆' => 96, 'MgO' => 16][$f];
                if ($o === 0) {
                    return null;
                }
                $pct = $o / $masses[$f] * 100;

                return self::num("What is the percentage of oxygen by mass in {$f}? (M = {$masses[$f]} g/mol)", round($pct, 1), [round(100 - $pct, 1), round($pct / 2, 1), round($o, 1)], '%', "Oxygen mass {$o} g out of {$masses[$f]} g = ".self::f($pct, 1).'%.', 'hard', 1);
            },
        );

        $reactions = [
            ['2H₂ + O₂ → 2H₂O', 'H₂', 2, 'H₂O', 2, 18],
            ['N₂ + 3H₂ → 2NH₃', 'N₂', 1, 'NH₃', 2, 17],
            ['N₂ + 3H₂ → 2NH₃', 'H₂', 3, 'NH₃', 2, 17],
            ['CH₄ + 2O₂ → CO₂ + 2H₂O', 'CH₄', 1, 'CO₂', 1, 44],
            ['CH₄ + 2O₂ → CO₂ + 2H₂O', 'CH₄', 1, 'H₂O', 2, 18],
            ['CaCO₃ → CaO + CO₂', 'CaCO₃', 1, 'CO₂', 1, 44],
            ['CaCO₃ → CaO + CO₂', 'CaCO₃', 1, 'CaO', 1, 56],
            ['2Mg + O₂ → 2MgO', 'Mg', 2, 'MgO', 2, 40],
            ['C + O₂ → CO₂', 'C', 1, 'CO₂', 1, 44],
            ['2KClO₃ → 2KCl + 3O₂', 'KClO₃', 2, 'O₂', 3, 32],
            ['Zn + 2HCl → ZnCl₂ + H₂', 'Zn', 1, 'H₂', 1, 2],
            ['2Na + 2H₂O → 2NaOH + H₂', 'Na', 2, 'H₂', 1, 2],
            ['C₃H₈ + 5O₂ → 3CO₂ + 4H₂O', 'C₃H₈', 1, 'CO₂', 3, 44],
            ['2H₂O₂ → 2H₂O + O₂', 'H₂O₂', 2, 'O₂', 1, 32],
        ];
        $g['Chemistry|Stoichiometry'] = self::mix(
            function () use ($reactions) {
                [$eq, $r, $cr, $p, $cp] = self::pick($reactions);
                $n = self::pick([1, 2, 3, 4, 6]);
                $out = $n * $cp / $cr;

                return self::num("In {$eq}, how many moles of {$p} form from {$n} mol of {$r}?", $out, [$n * $cr / $cp, $n, $n * $cp], ' mol', "Mole ratio {$r} : {$p} = {$cr} : {$cp}, so ".self::f($out).' mol.', 'medium');
            },
            function () use ($reactions) {
                [$eq, $r, $cr, $p, $cp, $mp] = self::pick($reactions);
                $n = self::pick([1, 2, 4]);
                $mass = $n * $cp / $cr * $mp;

                return self::num("In {$eq}, what mass of {$p} forms from {$n} mol of {$r}? (M of {$p} = {$mp} g/mol)", $mass, [$n * $mp, $mass * 2, $n * $cr / $cp * $mp], ' g', "Moles of {$p} = ".self::f($n * $cp / $cr).'; mass = '.self::f($mass).' g.', 'hard');
            },
            function () {
                $m = self::pick([50, 100, 200, 250, 500]);

                return self::num("How much CO₂ (in g) is released when {$m} g of CaCO₃ is heated completely? (CaCO₃ → CaO + CO₂; CaCO₃ = 100, CO₂ = 44)", $m * 0.44, [$m * 0.56, $m, $m * 0.44 * 2], ' g', "100 g gives 44 g CO₂, so {$m} g gives ".self::f($m * 0.44).' g.', 'medium');
            },
            function () {
                [$h, $o] = [self::pick([2, 4, 6, 8, 10]), self::pick([1, 2, 3, 4, 5])];
                $limit = $h / 2 < $o ? 'H₂' : ($h / 2 > $o ? 'O₂' : 'Neither (exact ratio)');

                return self::q("For 2H₂ + O₂ → 2H₂O, {$h} mol H₂ reacts with {$o} mol O₂. Which is the limiting reagent?", $limit, array_diff(['H₂', 'O₂', 'Neither (exact ratio)', 'H₂O'], [$limit]), "H₂ needs half as many moles of O₂: {$h} mol H₂ needs ".self::f($h / 2).' mol O₂.', 'hard');
            },
            function () {
                $n = self::r(1, 6);

                return self::num("How many litres of O₂ at STP are needed to burn {$n} mol of CH₄? (CH₄ + 2O₂ → CO₂ + 2H₂O)", $n * 2 * 22.4, [$n * 22.4, $n * 2, $n * 44.8 * 2], ' L', '2 mol O₂ per mol CH₄; '.(2 * $n).' × 22.4 = '.self::f($n * 44.8).' L.', 'hard');
            },
        );

        $g['Chemistry|Neutralisation'] = self::mix(
            function () {
                [$m1, $v1, $m2] = [self::pick([0.1, 0.2, 0.5, 1]), self::pick([10, 20, 25, 50]), self::pick([0.1, 0.2, 0.25, 0.5])];

                return self::num('What volume of '.self::f($m2)." M NaOH neutralises {$v1} mL of ".self::f($m1).' M HCl?', $m1 * $v1 / $m2, [$m2 * $v1 / $m1, $v1, $m1 * $v1], ' mL', 'M₁V₁ = M₂V₂ → V₂ = '.self::f($m1)." × {$v1}/".self::f($m2).' = '.self::f($m1 * $v1 / $m2).' mL.', 'medium');
            },
            function () {
                [$m, $v] = [self::pick([0.1, 0.2, 0.5]), self::pick([20, 25, 50, 100])];

                return self::num("How many moles of NaOH neutralise {$v} mL of ".self::f($m).' M H₂SO₄?', 2 * $m * $v / 1000, [$m * $v / 1000, $m * $v, 4 * $m * $v / 1000], ' mol', 'H₂SO₄ is dibasic: n(NaOH) = 2 × '.self::f($m)." × {$v}/1000 = ".self::f(2 * $m * $v / 1000, 3).' mol.', 'hard', 3);
            },
            function () {
                $n = self::pick([0.1, 0.2, 0.25, 0.5, 1]);

                return self::num('What mass of NaOH (M = 40) neutralises '.self::f($n).' mol of HCl?', 40 * $n, [40 / $n, 36.5 * $n, 80 * $n], ' g', '1 : 1 reaction: '.self::f($n).' mol NaOH × 40 = '.self::f(40 * $n).' g.', 'medium');
            },
            function () {
                return self::fromTable([
                    ['HCl + NaOH', 'NaCl + H₂O'], ['H₂SO₄ + 2NaOH', 'Na₂SO₄ + 2H₂O'], ['HNO₃ + KOH', 'KNO₃ + H₂O'], ['2HCl + Ca(OH)₂', 'CaCl₂ + 2H₂O'],
                    ['H₂SO₄ + 2KOH', 'K₂SO₄ + 2H₂O'], ['HCl + NH₄OH', 'NH₄Cl + H₂O'], ['2HCl + Mg(OH)₂', 'MgCl₂ + 2H₂O'], ['HNO₃ + NaOH', 'NaNO₃ + H₂O'],
                ], 1, fn ($r) => "Complete the neutralisation: {$r[0]} → ?", fn ($r) => "Acid + base → salt + water: {$r[0]} → {$r[1]}.", 'easy');
            },
            function () {
                [$m, $v] = [self::pick([0.1, 0.2, 0.5, 1]), self::pick([10, 20, 25, 40])];
                $vb = self::pick([10, 20, 25, 50]);

                return self::num("{$v} mL of HCl is exactly neutralised by {$vb} mL of ".self::f($m).' M NaOH. What is the molarity of the HCl?', $m * $vb / $v, [$m * $v / $vb, $m, $m * $vb], ' M', 'M(HCl) = '.self::f($m)." × {$vb}/{$v} = ".self::f($m * $vb / $v, 3).' M.', 'medium', 3);
            },
            function () {
                return self::facts([
                    ['The heat of neutralisation of a strong acid by a strong base is about', '−57 kJ/mol', '−13.7 kJ/mol', '+57 kJ/mol', '0 kJ/mol', 'H⁺ + OH⁻ → H₂O releases about 57 kJ per mole.', 'hard'],
                    ['An antacid relieves acidity because it', 'Neutralises excess stomach acid', 'Adds more acid', 'Kills bacteria', 'Dissolves food', 'Antacids such as Mg(OH)₂ are weak bases.', 'easy'],
                    ['The ionic equation for neutralisation is', 'H⁺ + OH⁻ → H₂O', 'Na⁺ + Cl⁻ → NaCl', 'H₂ + O₂ → H₂O', 'H⁺ + Cl⁻ → HCl', 'Spectator ions cancel, leaving H⁺ + OH⁻ → H₂O.', 'medium'],
                    ['A titration endpoint for strong acid vs strong base is usually shown with', 'Phenolphthalein', 'Starch', 'Litmus paper only', 'Universal soap', 'Phenolphthalein turns pink just past neutral.', 'medium'],
                ])(self::r(0, 3));
            },
        );

        $g['Chemistry|pH Scale'] = $ph = self::mix(
            function () {
                $n = self::r(1, 6);

                return self::num('What is the pH of a 10⁻'.self::sup($n).' M HCl solution?', $n, [14 - $n, $n + 1, -$n], '', 'Strong acid: [H⁺] = 10⁻'.self::sup($n).", so pH = {$n}.", 'easy');
            },
            function () {
                $n = self::r(1, 5);

                return self::num('What is the pH of a 10⁻'.self::sup($n).' M NaOH solution?', 14 - $n, [$n, 14 + $n, 7 - $n], '', "pOH = {$n}, so pH = 14 − {$n} = ".(14 - $n).'.', 'medium');
            },
            function () {
                $p = self::r(1, 13);
                $nat = $p < 7 ? 'Acidic' : ($p > 7 ? 'Basic' : 'Neutral');

                return self::q("A solution has pH {$p}. It is", $nat, array_diff(['Acidic', 'Basic', 'Neutral', 'Cannot say'], [$nat]), 'pH < 7 acidic, 7 neutral, > 7 basic (at 25 °C).', 'easy');
            },
            function () {
                $poh = self::r(2, 12);

                return self::num("A solution has pOH = {$poh}. What is its pH?", 14 - $poh, [$poh, 7 + $poh, $poh - 7], '', 'pH + pOH = 14, so pH = '.(14 - $poh).'.', 'easy');
            },
            function () {
                [$a, $b] = [self::r(1, 5), self::r(1, 4)];

                return self::num("Solution A has pH {$a} and solution B has pH ".($a + $b).'. How many times more H⁺ does A have than B?', 10 ** $b, [$b, 10 * $b, 2 ** $b], ' times', "Each pH unit is a factor of 10: 10^{$b} = ".(10 ** $b).'.', 'hard');
            },
            function () {
                $n = self::r(2, 12);

                return self::q("A solution has pH {$n}. What is [H⁺]?", '10⁻'.self::sup($n).' M', ['10⁻'.self::sup(14 - $n).' M', "{$n} M", '10'.self::sup($n).' M'], '[H⁺] = 10^(−pH).', 'medium');
            },
        );

        $g['Chemistry|Bohr Model'] = self::mix(
            function () {
                $n = self::r(1, 5);
                $e = -13.6 / ($n * $n);

                return self::num("What is the energy of the electron in the n = {$n} orbit of hydrogen?", round($e, 2), [round(-13.6 / $n, 2), round(13.6 / ($n * $n), 2), round(-13.6 * $n, 2)], ' eV', "Eₙ = −13.6/n² = −13.6/{$n}² = ".self::f($e).' eV.', 'easy');
            },
            function () {
                $n = self::r(1, 5);

                return self::num("What is the radius of the n = {$n} Bohr orbit of hydrogen? (r₁ = 0.529 Å)", 0.529 * $n * $n, [0.529 * $n, 0.529 / $n, 0.529 * $n * $n * 2], ' Å', 'rₙ = 0.529 n² = '.self::f(0.529 * $n * $n, 3).' Å.', 'medium', 3);
            },
            function () {
                $n = self::r(2, 7);

                return self::num("An electron falls from n = {$n} to n = 1 in a sample of hydrogen atoms. How many different spectral lines can be emitted at most?", $n * ($n - 1) / 2, [$n - 1, $n, $n * $n], '', "Lines = n(n − 1)/2 = {$n}×".($n - 1).'/2 = '.($n * ($n - 1) / 2).'.', 'medium');
            },
            function () {
                [$lo, $hi] = self::pick([[1, 2], [1, 3], [2, 3], [2, 4], [1, 4], [3, 4]]);
                $e = 13.6 * (1 / ($lo * $lo) - 1 / ($hi * $hi));

                return self::num("What energy is emitted when the electron of hydrogen falls from n = {$hi} to n = {$lo}?", round($e, 2), [round(13.6 / ($hi * $hi), 2), round(13.6 / ($lo * $lo), 2), round(13.6 * ($hi - $lo), 2)], ' eV', "ΔE = 13.6(1/{$lo}² − 1/{$hi}²) = ".self::f($e).' eV.', 'hard');
            },
            function () {
                $z = self::pick([[2, 'He⁺'], [3, 'Li²⁺']]);
                $n = self::r(1, 3);
                $e = -13.6 * $z[0] * $z[0] / ($n * $n);

                return self::num("What is the energy of the electron in the n = {$n} orbit of {$z[1]}?", round($e, 2), [round(-13.6 / ($n * $n), 2), round(-13.6 * $z[0] / ($n * $n), 2), round(-13.6 * $z[0] * $z[0] / $n, 2)], ' eV', "Eₙ = −13.6 Z²/n² = −13.6 × {$z[0]}²/{$n}² = ".self::f($e).' eV.', 'hard');
            },
            function () {
                return self::fromTable([
                    ['Lyman', 'Ultraviolet', 'n = 1'], ['Balmer', 'Visible', 'n = 2'], ['Paschen', 'Infrared', 'n = 3'], ['Brackett', 'Infrared (far)', 'n = 4'], ['Pfund', 'Infrared (very far)', 'n = 5'],
                ], 2, fn ($r) => "The {$r[0]} series of hydrogen ends on which level?", fn ($r) => "{$r[0]} series: transitions to {$r[2]} ({$r[1]} region).", 'medium');
            },
        );

        $g['Chemistry|Quantum Numbers'] = self::mix(
            function () {
                $n = self::r(1, 6);

                return self::num("How many orbitals are there in the shell with n = {$n}?", $n * $n, [2 * $n * $n, $n, 2 * $n], '', 'Orbitals in a shell = n² = '.($n * $n).'.', 'easy');
            },
            function () {
                $n = self::r(1, 6);

                return self::num("What is the maximum number of electrons in the shell with n = {$n}?", 2 * $n * $n, [$n * $n, 2 * $n, 8], '', 'Maximum electrons = 2n² = '.(2 * $n * $n).'.', 'easy');
            },
            function () {
                $l = self::pick([[0, 's'], [1, 'p'], [2, 'd'], [3, 'f']]);

                return self::num("How many orbitals are there in an {$l[1]} subshell (l = {$l[0]})?", 2 * $l[0] + 1, [2 * (2 * $l[0] + 1), $l[0] + 1, 2 * $l[0]], '', 'Orbitals = 2l + 1 = '.(2 * $l[0] + 1).'.', 'easy');
            },
            function () {
                $o = self::pick([['2s', 2, 0], ['2p', 2, 1], ['3s', 3, 0], ['3p', 3, 1], ['3d', 3, 2], ['4s', 4, 0], ['4p', 4, 1], ['4d', 4, 2], ['4f', 4, 3], ['5s', 5, 0], ['5p', 5, 1], ['5d', 5, 2]]);
                $radial = $o[1] - $o[2] - 1;

                return self::num("How many radial nodes does a {$o[0]} orbital have?", $radial, [$o[2], $o[1] - 1, $radial + 1], '', "Radial nodes = n − l − 1 = {$o[1]} − {$o[2]} − 1 = {$radial}.", 'medium');
            },
            function () {
                $o = self::pick([['2p', 1], ['3d', 2], ['4f', 3], ['3p', 1], ['4d', 2], ['5f', 3], ['3s', 0]]);

                return self::num("How many angular nodes does a {$o[0]} orbital have?", $o[1], [$o[1] + 1, (int) $o[0][0] - 1, max(0, $o[1] - 1) === $o[1] ? 2 : max(0, $o[1] - 1)], '', "Angular nodes = l = {$o[1]}.", 'medium');
            },
            function () {
                $set = self::pick([
                    ['n = 2, l = 2, m = 0', 'l cannot equal n'], ['n = 3, l = 1, m = −2', '|m| cannot exceed l'], ['n = 1, l = 1, m = 0', 'l cannot equal n'], ['n = 2, l = 1, m = 2', '|m| cannot exceed l'], ['n = 0, l = 0, m = 0', 'n must be at least 1'],
                ]);
                $valid = ['n = 2, l = 1, m = −1', 'n = 3, l = 2, m = 2', 'n = 4, l = 0, m = 0', 'n = 3, l = 1, m = 0', 'n = 4, l = 3, m = −3', 'n = 1, l = 0, m = 0'];
                shuffle($valid);

                return self::q('Which set of quantum numbers is NOT allowed?', $set[0], array_slice($valid, 0, 3), "{$set[1]}: l = 0 … n − 1 and m = −l … +l.", 'hard');
            },
            function () {
                $l = self::pick([[1, 'p'], [2, 'd'], [3, 'f']]);

                return self::num("What is the maximum number of electrons in a {$l[1]} subshell?", 2 * (2 * $l[0] + 1), [2 * $l[0] + 1, 4 * $l[0], 8], '', '2(2l + 1) = '.(2 * (2 * $l[0] + 1)).' electrons.', 'easy');
            },
        );

        $bonds = [['NaCl', 'Ionic'], ['KBr', 'Ionic'], ['MgO', 'Ionic'], ['CaCl₂', 'Ionic'], ['LiF', 'Ionic'], ['Na₂O', 'Ionic'], ['K₂S', 'Ionic'], ['CaO', 'Ionic'], ['MgCl₂', 'Ionic'], ['BaCl₂', 'Ionic'], ['H₂O', 'Covalent'], ['CH₄', 'Covalent'], ['NH₃', 'Covalent'], ['CO₂', 'Covalent'], ['HCl (gas)', 'Covalent'], ['Cl₂', 'Covalent'], ['O₂', 'Covalent'], ['N₂', 'Covalent'], ['CCl₄', 'Covalent'], ['C₂H₄', 'Covalent'], ['SO₂', 'Covalent'], ['PCl₃', 'Covalent']];
        $g['Chemistry|Ionic & Covalent Bonds'] = self::mix(
            function () use ($bonds) {
                $ionic = array_values(array_filter($bonds, fn ($b) => $b[1] === 'Ionic'));
                $cov = array_values(array_filter($bonds, fn ($b) => $b[1] === 'Covalent'));
                shuffle($cov);
                $c = self::pick($ionic);

                return self::q('Which of these compounds is ionic?', $c[0], [$cov[0][0], $cov[1][0], $cov[2][0]], "{$c[0]} forms from a metal and a non-metal by electron transfer.", 'easy');
            },
            function () use ($bonds) {
                $ionic = array_values(array_filter($bonds, fn ($b) => $b[1] === 'Ionic'));
                $cov = array_values(array_filter($bonds, fn ($b) => $b[1] === 'Covalent'));
                shuffle($ionic);
                $c = self::pick($cov);

                return self::q('Which of these compounds is covalent?', $c[0], [$ionic[0][0], $ionic[1][0], $ionic[2][0]], "{$c[0]} is formed by sharing electrons between non-metals.", 'easy');
            },
            function () {
                return self::fromTable([
                    ['H₂', '1'], ['Cl₂', '1'], ['O₂', '2'], ['N₂', '3'], ['CO₂', '4'], ['CH₄', '4'], ['NH₃', '3'], ['H₂O', '2'], ['C₂H₂', '5'], ['C₂H₄', '6'], ['HCN', '4'], ['C₂H₆', '7'],
                ], 1, fn ($r) => "How many shared electron pairs (bonds counted as pairs) are there in {$r[0]}?", fn ($r) => "{$r[0]} has {$r[1]} shared electron pair(s).", 'medium');
            },
            function () {
                return self::fromTable([
                    ['N₂', 'Triple bond'], ['O₂', 'Double bond'], ['Cl₂', 'Single bond'], ['H₂', 'Single bond'], ['C₂H₂ (C–C)', 'Triple bond'], ['C₂H₄ (C–C)', 'Double bond'], ['C₂H₆ (C–C)', 'Single bond'], ['CO₂ (C–O)', 'Double bond'], ['HCN (C–N)', 'Triple bond'], ['HCl', 'Single bond'],
                ], 1, fn ($r) => "What type of bond is present in {$r[0]}?", fn ($r) => "{$r[0]}: {$r[1]}.", 'easy');
            },
            function () {
                return self::facts([
                    ['Ionic compounds generally', 'Have high melting points and conduct when molten', 'Are gases at room temperature', 'Never dissolve in water', 'Conduct electricity as solids', 'Strong electrostatic forces in the lattice; ions move only when molten or dissolved.', 'medium'],
                    ['A coordinate (dative) bond is formed when', 'Both shared electrons come from one atom', 'Electrons are fully transferred', 'Two metals combine', 'No electrons are shared', 'In a dative bond one atom donates the lone pair, e.g. NH₄⁺.', 'medium'],
                    ['Which has a polar covalent bond?', 'HCl', 'Cl₂', 'H₂', 'N₂', 'Cl is more electronegative than H, so H–Cl is polar.', 'medium'],
                    ['The bond in KCl forms by', 'Transfer of one electron from K to Cl', 'Sharing of electrons', 'Metallic bonding', 'Hydrogen bonding', 'K loses one electron and Cl gains it.', 'easy'],
                    ['Which molecule contains a coordinate bond?', 'NH₄⁺', 'CH₄', 'H₂O', 'Cl₂', 'NH₃ donates its lone pair to H⁺.', 'hard'],
                    ['Electronegativity difference above about 1.7 usually means the bond is', 'Ionic', 'Non-polar covalent', 'Metallic', 'Coordinate', 'A large difference leads to electron transfer.', 'hard'],
                    ['Sigma (σ) bonds are formed by', 'Head-on overlap of orbitals', 'Sideways overlap of p orbitals', 'Transfer of electrons', 'Nuclear attraction only', 'π bonds form by sideways overlap; σ bonds by head-on overlap.', 'medium'],
                    ['How many σ and π bonds are in N₂?', '1 σ and 2 π', '3 σ', '2 σ and 1 π', '0 σ and 3 π', 'A triple bond is one σ plus two π bonds.', 'hard'],
                ])(self::r(0, 7));
            },
        );

        $vsepr = [
            ['CH₄', 'Tetrahedral', '109.5°', '0'], ['NH₃', 'Trigonal pyramidal', '107°', '1'], ['H₂O', 'Bent (V-shaped)', '104.5°', '2'], ['BF₃', 'Trigonal planar', '120°', '0'], ['CO₂', 'Linear', '180°', '0'],
            ['BeCl₂', 'Linear', '180°', '0'], ['PCl₅', 'Trigonal bipyramidal', '90° and 120°', '0'], ['SF₆', 'Octahedral', '90°', '0'], ['XeF₂', 'Linear', '180°', '3'], ['XeF₄', 'Square planar', '90°', '2'],
            ['SF₄', 'See-saw', '< 120° and < 90°', '1'], ['ClF₃', 'T-shaped', '< 90°', '2'], ['NH₄⁺', 'Tetrahedral', '109.5°', '0'], ['SO₂', 'Bent (V-shaped)', '~119°', '1'], ['IF₅', 'Square pyramidal', '< 90°', '1'],
            ['IF₇', 'Pentagonal bipyramidal', '72° and 90°', '0'], ['H₂S', 'Bent (V-shaped)', '~92°', '2'], ['SiCl₄', 'Tetrahedral', '109.5°', '0'], ['PH₃', 'Trigonal pyramidal', '~93.5°', '1'], ['BrF₅', 'Square pyramidal', '< 90°', '1'],
        ];
        $g['Chemistry|VSEPR Theory'] = self::mix(
            fn () => self::fromTable($vsepr, 1, fn ($r) => "According to VSEPR theory, what is the shape of {$r[0]}?", fn ($r) => "{$r[0]} has {$r[3]} lone pair(s) on the central atom, giving a {$r[1]} shape.", 'medium'),
            fn () => self::fromTable($vsepr, 3, fn ($r) => "How many lone pairs are on the central atom of {$r[0]}?", fn ($r) => "{$r[0]}: {$r[3]} lone pair(s), shape {$r[1]}.", 'hard'),
            function () use ($vsepr) {
                $r = self::pick($vsepr);
                $others = array_values(array_filter($vsepr, fn ($x) => $x[1] !== $r[1]));
                shuffle($others);

                return self::q("Which molecule has a {$r[1]} shape?", $r[0], [$others[0][0], $others[1][0], $others[2][0]], "{$r[0]} is {$r[1]}.", 'medium');
            },
            fn () => self::fromTable(array_values(array_filter($vsepr, fn ($r) => str_contains($r[2], '°') && ! str_contains($r[2], '<') && ! str_contains($r[2], 'and'))), 2, fn ($r) => "What is the approximate bond angle in {$r[0]}?", fn ($r) => "{$r[0]} ({$r[1]}): about {$r[2]}.", 'medium'),
            fn () => self::facts([
                ['Bond angle order is', 'CH₄ > NH₃ > H₂O', 'H₂O > NH₃ > CH₄', 'NH₃ > CH₄ > H₂O', 'All equal', 'Lone pairs repel more and squeeze the bond angle: 109.5° > 107° > 104.5°.', 'hard'],
                ['Which repulsion is the strongest in VSEPR theory?', 'Lone pair–lone pair', 'Bond pair–bond pair', 'Lone pair–bond pair', 'All are equal', 'lp–lp > lp–bp > bp–bp.', 'medium'],
                ['The hybridisation of carbon in CH₄ is', 'sp³', 'sp²', 'sp', 'dsp²', 'Four σ bonds, no lone pairs → sp³ (tetrahedral).', 'easy'],
                ['The hybridisation of B in BF₃ is', 'sp²', 'sp³', 'sp', 'sp³d', 'Three bond pairs, no lone pairs → sp² (trigonal planar).', 'medium'],
                ['The hybridisation of S in SF₆ is', 'sp³d²', 'sp³d', 'sp³', 'dsp²', 'Six bond pairs → sp³d² (octahedral).', 'hard'],
            ])(self::r(0, 4)),
        );

        /* ---------------------------------------------------- Science (Class 6–10) */
        $g['Science|Acids & pH'] = self::mix(
            $ph,
            fn () => self::fromTable([
                ['Vinegar', 'Acetic acid'], ['Lemon / orange', 'Citric acid'], ['Curd / sour milk', 'Lactic acid'], ['Ant sting / nettle', 'Methanoic (formic) acid'], ['Tomato', 'Oxalic acid'], ['Tamarind', 'Tartaric acid'], ['Stomach (gastric juice)', 'Hydrochloric acid'], ['Apple', 'Malic acid'],
            ], 1, fn ($r) => "Which acid is found in {$r[0]}?", fn ($r) => "{$r[0]} contains {$r[1]}.", 'easy'),
            fn () => self::fromTable([
                ['Blue litmus in an acid', 'Turns red'], ['Red litmus in a base', 'Turns blue'], ['Phenolphthalein in a base', 'Turns pink'], ['Methyl orange in an acid', 'Turns red'], ['Turmeric in a base', 'Turns reddish-brown'], ['Phenolphthalein in an acid', 'Stays colourless'],
            ], 1, fn ($r) => "What happens to {$r[0]}?", fn ($r) => "{$r[0]}: {$r[1]}.", 'easy'),
            fn () => self::fromTable([
                ['Baking soda', 'NaHCO₃'], ['Washing soda', 'Na₂CO₃·10H₂O'], ['Bleaching powder', 'CaOCl₂'], ['Plaster of Paris', 'CaSO₄·½H₂O'], ['Common salt', 'NaCl'], ['Gypsum', 'CaSO₄·2H₂O'], ['Slaked lime', 'Ca(OH)₂'], ['Quick lime', 'CaO'],
            ], 1, fn ($r) => "What is the chemical formula of {$r[0]}?", fn ($r) => "{$r[0]} is {$r[1]}.", 'medium'),
        );

        $g['Science|Atomic Mass'] = self::mix(
            $molar,
            function () {
                $f = self::pick([['H₂SO₄', 7], ['CaCO₃', 5], ['C₆H₁₂O₆', 24], ['NH₃', 4], ['CO₂', 3], ['C₂H₅OH', 9], ['Al₂O₃', 5], ['NaHCO₃', 6], ['Ca(OH)₂', 5], ['H₂O', 3], ['CH₄', 5], ['Na₂CO₃', 6]]);

                return self::num("How many atoms are there in one molecule (formula unit) of {$f[0]}?", $f[1], [$f[1] + 1, $f[1] - 1, $f[1] * 2], '', "Count every atom in {$f[0]}: {$f[1]}.", 'easy');
            },
            fn () => self::fromTable([
                ['Hydrogen', '1 u'], ['Carbon', '12 u'], ['Nitrogen', '14 u'], ['Oxygen', '16 u'], ['Sodium', '23 u'], ['Magnesium', '24 u'], ['Sulphur', '32 u'], ['Chlorine', '35.5 u'], ['Calcium', '40 u'], ['Iron', '56 u'], ['Aluminium', '27 u'], ['Potassium', '39 u'],
            ], 1, fn ($r) => "What is the atomic mass of {$r[0]}?", fn ($r) => "{$r[0]}: {$r[1]}.", 'easy'),
            fn () => self::facts([
                ['One atomic mass unit (u) is defined as', '1/12 the mass of a carbon-12 atom', 'The mass of one hydrogen atom', '1/16 the mass of an oxygen atom', 'The mass of a proton', 'The modern standard is 1/12 of a ¹²C atom.', 'medium'],
                ['The number of particles in one mole is called', 'Avogadro\'s number', 'Atomic number', 'Mass number', 'Valency', 'Nₐ = 6.022 × 10²³ per mole.', 'easy'],
                ['Which law states that a compound always contains the same elements in the same proportion by mass?', 'Law of constant proportions', 'Law of conservation of mass', 'Avogadro\'s law', 'Boyle\'s law', 'Proposed by Proust.', 'medium'],
            ])(self::r(0, 2)),
        );

        $g['Science|Electric Current'] = self::mix(
            $ohm,
            function () {
                [$i, $t] = [self::pick([0.5, 1, 2, 3, 5]), self::pick([10, 30, 60, 120, 300])];

                return self::num('A current of '.self::f($i)." A flows for {$t} s. How much charge passes?", $i * $t, [$i / $t, $t / $i, $i * $t * 2], ' C', 'Q = It = '.self::f($i)." × {$t} = ".self::f($i * $t).' C.', 'easy');
            },
            function () {
                [$q, $t] = [self::pick([60, 120, 240, 300, 600]), self::pick([30, 60, 120])];

                return self::num("{$q} C of charge flows through a wire in {$t} s. What is the current?", $q / $t, [$q * $t, $t / $q, $q / $t * 2], ' A', "I = Q/t = {$q}/{$t} = ".self::f($q / $t).' A.', 'easy');
            },
            function () {
                [$q, $v] = [self::pick([2, 5, 10, 20, 50]), self::pick([3, 6, 9, 12])];

                return self::num("How much work is done in moving {$q} C of charge across a potential difference of {$v} V?", $q * $v, [$q / $v, $v / $q, $q + $v], ' J', "W = QV = {$q} × {$v} = ".($q * $v).' J.', 'medium');
            },
            function () {
                $q = self::pick([1, 2, 4, 8]);

                return self::q("How many electrons make up a charge of {$q} C? (e = 1.6 × 10⁻¹⁹ C)", self::f($q / 1.6, 4).' × 10¹⁹', [self::f($q * 1.6, 4).' × 10¹⁹', self::f($q / 1.6, 4).' × 10⁻¹⁹', '6.25 × 10²³'], "n = Q/e = {$q}/(1.6 × 10⁻¹⁹).", 'hard');
            },
            fn () => self::facts([
                ['The SI unit of electric current is', 'Ampere', 'Volt', 'Ohm', 'Coulomb', '1 A = 1 C/s.', 'easy'],
                ['An ammeter is connected in a circuit', 'In series', 'In parallel', 'Across the battery only', 'Anywhere, it does not matter', 'An ammeter measures current, so it must carry the same current.', 'easy'],
                ['A voltmeter is connected', 'In parallel across the component', 'In series', 'Only to the battery', 'Never in a circuit', 'It measures potential difference between two points.', 'easy'],
                ['Conventional current flows', 'From positive to negative terminal outside the cell', 'From negative to positive outside the cell', 'Only inside the battery', 'In both directions at once', 'Electrons flow the other way.', 'medium'],
            ])(self::r(0, 3)),
        );

        $g['Science|Resistance'] = self::mix(
            $networks,
            function () {
                $f = self::pick([[2, 'doubled'], [3, 'tripled']]);

                return self::q("A wire's length is {$f[1]} (same material and thickness). Its resistance", "Becomes {$f[0]} times", ["Becomes 1/{$f[0]}", 'Stays the same', 'Becomes '.($f[0] * $f[0]).' times'], 'R = ρL/A, so R ∝ L.', 'medium');
            },
            function () {
                $f = self::pick([[2, 'doubled'], [3, 'tripled']]);

                return self::q("A wire's area of cross-section is {$f[1]} (same length and material). Its resistance", "Becomes 1/{$f[0]}", ["Becomes {$f[0]} times", 'Stays the same', 'Becomes 1/'.($f[0] * $f[0])], 'R = ρL/A, so R ∝ 1/A.', 'medium');
            },
            function () {
                $n = self::pick([2, 3]);

                return self::q("A wire is stretched to {$n} times its length (volume constant). Its resistance becomes", ($n * $n).' times', ["{$n} times", 'Same', "1/{$n}"], "Length ×{$n} and area ÷{$n}, so R × {$n}² = ".($n * $n).'.', 'hard');
            },
            fn () => self::facts([
                ['The SI unit of resistivity is', 'Ohm metre (Ω m)', 'Ohm (Ω)', 'Ohm per metre', 'Siemens', 'ρ = RA/L has units Ω·m²/m = Ω m.', 'medium'],
                ['Which is the best conductor of electricity?', 'Silver', 'Iron', 'Nichrome', 'Glass', 'Silver has the lowest resistivity.', 'easy'],
                ['Nichrome is used in heating elements because it has', 'High resistivity and high melting point', 'Low resistivity', 'Low melting point', 'Magnetic properties', 'It gets hot without melting or oxidising easily.', 'medium'],
                ['Resistance of a metal wire usually', 'Increases with temperature', 'Decreases with temperature', 'Does not depend on temperature', 'Becomes zero when heated', 'Ions vibrate more and scatter electrons more.', 'medium'],
            ])(self::r(0, 3)),
        );

        $g['Science|Force and Laws of Motion'] = self::mix(
            $newton,
            fn () => self::facts([
                ['A body continues in its state of rest or uniform motion unless acted on by a net force. This is', 'Newton\'s first law (inertia)', 'Newton\'s second law', 'Newton\'s third law', 'Law of gravitation', 'The first law describes inertia.', 'easy'],
                ['Passengers lean forward when a bus suddenly stops because of', 'Inertia of motion', 'Inertia of rest', 'Friction only', 'Gravity', 'Their bodies tend to keep moving.', 'easy'],
                ['A rocket moves upward because of', 'Newton\'s third law', 'Newton\'s first law', 'Friction', 'Inertia of rest', 'Gases pushed down push the rocket up.', 'easy'],
                ['Inertia of a body depends on its', 'Mass', 'Speed', 'Shape', 'Colour', 'More mass means more inertia.', 'easy'],
                ['The SI unit of force is', 'Newton', 'Joule', 'Pascal', 'Watt', '1 N = 1 kg·m/s².', 'easy'],
                ['Impulse is equal to', 'Change in momentum', 'Force × distance', 'Mass × velocity²', 'Work done', 'Impulse = F × t = Δp.', 'medium'],
            ])(self::r(0, 5)),
            function () {
                [$f, $t] = [self::r(2, 20) * 5, self::pick([0.1, 0.2, 0.5, 2])];

                return self::num("A force of {$f} N acts on a ball for ".self::f($t).' s. What impulse does it give?', $f * $t, [$f / $t, $f + $t, $f * $t * 2], ' N·s', "Impulse = Ft = {$f} × ".self::f($t).' = '.self::f($f * $t).' N·s.', 'medium');
            },
        );

        $g['Science|Motion'] = self::mix(
            $kin,
            function () {
                [$d, $t] = [self::r(2, 50) * 10, self::pick([2, 4, 5, 10, 20])];

                return self::num("A cyclist covers {$d} m in {$t} s. What is the speed?", $d / $t, [$d * $t, $t / $d, $d / $t / 2], ' m/s', "Speed = distance/time = {$d}/{$t} = ".self::f($d / $t).' m/s.', 'easy');
            },
            function () {
                $k = self::pick([18, 36, 54, 72, 90, 108]);

                return self::num("Convert {$k} km/h into m/s.", $k * 5 / 18, [$k * 18 / 5, $k / 10, $k * 1000], ' m/s', "Multiply by 5/18: {$k} × 5/18 = ".($k * 5 / 18).' m/s.', 'medium');
            },
            function () {
                [$d1, $d2, $t1, $t2] = [self::r(2, 10) * 10, self::r(2, 10) * 10, self::r(1, 5), self::r(1, 5)];

                return self::num("A car goes {$d1} km in {$t1} h and then {$d2} km in {$t2} h. What is its average speed?", ($d1 + $d2) / ($t1 + $t2), [($d1 / $t1 + $d2 / $t2) / 2, ($d1 + $d2) / $t1, $d1 / $t1], ' km/h', 'Average speed = total distance/total time = '.($d1 + $d2).'/'.($t1 + $t2).' = '.self::f(($d1 + $d2) / ($t1 + $t2)).' km/h.', 'hard');
            },
            function () {
                $r = self::pick([7, 14, 21, 35]);

                return self::q("An athlete runs once around a circular track of radius {$r} m and returns to the start. What is the displacement?", '0 m', [(2 * 22 * $r / 7).' m', ($r * 2).' m', "{$r} m"], 'Start and end points are the same, so displacement is zero.', 'medium');
            },
            fn () => self::facts([
                ['The slope of a distance–time graph gives', 'Speed', 'Acceleration', 'Distance', 'Force', 'Slope = distance/time.', 'easy'],
                ['The area under a velocity–time graph gives', 'Displacement', 'Acceleration', 'Speed', 'Force', 'Area = velocity × time.', 'medium'],
                ['A body moving in a circle at constant speed has', 'Accelerated motion', 'Uniform velocity', 'Zero acceleration', 'No displacement ever', 'Its direction keeps changing.', 'medium'],
            ])(self::r(0, 2)),
        );

        /* ---------------------------------------------------- Biology (shared with Science where the topic matches) */
        $cellDivision = self::mix(
            function () {
                $n2 = self::pick([8, 14, 16, 20, 24, 40, 46, 48]);
                $ask = self::pick([
                    ['each daughter cell after mitosis', $n2, 'Mitosis keeps the chromosome number the same (2n).'],
                    ['each gamete formed by meiosis', $n2 / 2, 'Meiosis halves the chromosome number (n).'],
                    ['each cell after meiosis I', $n2 / 2, 'Homologous chromosomes separate in meiosis I, giving n chromosomes.'],
                ]);

                return self::num("A cell has 2n = {$n2} chromosomes. How many chromosomes are in {$ask[0]}?", $ask[1], [$ask[1] * 2, $ask[1] === $n2 ? $n2 / 2 : $n2 * 2, $ask[1] / 2], '', $ask[2], 'medium');
            },
            function () {
                $k = self::r(2, 7);

                return self::num("One cell divides by mitosis {$k} times in a row (every cell divides each time). How many cells are formed?", 2 ** $k, [2 * $k, $k * $k, 2 ** ($k - 1)], '', "Cells double each time: 2^{$k} = ".(2 ** $k).'.', 'medium');
            },
            function () {
                $k = self::r(2, 25);

                return self::num("How many cells are produced when {$k} cells complete meiosis?", 4 * $k, [2 * $k, $k, 8 * $k], '', "Each meiosis gives 4 cells: 4 × {$k} = ".(4 * $k).'.', 'easy');
            },
            fn () => self::fromTable([
                ['Prophase', 'Chromosomes condense and the nuclear envelope breaks down'], ['Metaphase', 'Chromosomes line up at the equator of the cell'], ['Anaphase', 'Sister chromatids separate and move to opposite poles'],
                ['Telophase', 'Nuclear envelopes re-form around the two sets of chromosomes'], ['Cytokinesis', 'The cytoplasm divides to form two cells'], ['S phase', 'DNA is replicated'],
                ['G₁ phase', 'The cell grows and makes proteins before DNA replication'], ['Pachytene', 'Crossing over takes place'], ['Zygotene', 'Homologous chromosomes pair up (synapsis)'], ['Diakinesis', 'Chiasmata terminalise; the last stage of prophase I'],
            ], 0, fn ($r) => "In which stage does this happen: {$r[1]}?", fn ($r) => "{$r[0]}: ".lcfirst($r[1]).'.', 'medium'),
            fn () => self::facts([
                ['Crossing over occurs between', 'Non-sister chromatids of homologous chromosomes', 'Sister chromatids', 'Non-homologous chromosomes', 'Centrioles', 'Exchange between non-sister chromatids creates new combinations.', 'hard'],
                ['Which division is called reduction division?', 'Meiosis I', 'Mitosis', 'Meiosis II', 'Amitosis', 'The chromosome number halves in meiosis I.', 'medium'],
                ['Mitosis is important for', 'Growth and repair', 'Making gametes', 'Crossing over', 'Halving chromosome number', 'Mitosis makes identical cells.', 'easy'],
                ['If a cell has 2C DNA in G₁, how much DNA does it have after S phase?', '4C', '2C', 'C', '8C', 'DNA doubles during S phase.', 'hard'],
                ['The spindle fibres attach to chromosomes at the', 'Kinetochore (centromere)', 'Telomere', 'Nucleolus', 'Chromomere', 'Kinetochores on the centromere hold spindle fibres.', 'medium'],
            ])(self::r(0, 4)),
        );
        $g['Biology|Cell Division'] = $cellDivision;
        $g['Science|Cell Division'] = $cellDivision;

        $organelles = [
            ['Mitochondrion', 'is the site of aerobic respiration', 'Aerobic respiration and ATP production'], ['Chloroplast', 'carries out photosynthesis', 'Photosynthesis'], ['Ribosome', 'is the site of protein synthesis', 'Protein synthesis'],
            ['Lysosome', 'contains hydrolytic enzymes for digestion inside the cell', 'Intracellular digestion'], ['Golgi apparatus', 'packages and modifies proteins for secretion', 'Packaging and secretion of proteins'], ['Rough endoplasmic reticulum', 'has ribosomes and helps make proteins for export', 'Synthesis of secretory proteins'],
            ['Smooth endoplasmic reticulum', 'makes lipids and steroids', 'Lipid and steroid synthesis'], ['Nucleus', 'controls the cell and holds the DNA', 'Stores genetic material and controls the cell'], ['Nucleolus', 'makes ribosomal RNA', 'Synthesis of rRNA'],
            ['Centriole', 'organises the spindle in animal cells', 'Formation of spindle fibres'], ['Vacuole', 'stores water and keeps plant cells turgid', 'Storage and turgidity'], ['Cell wall', 'gives shape and protection to plant cells', 'Support and protection'],
            ['Plasma membrane', 'controls what enters and leaves the cell', 'Selective permeability'], ['Peroxisome', 'breaks down hydrogen peroxide', 'Breakdown of hydrogen peroxide'], ['Cytoskeleton', 'gives the cell shape and helps it move', 'Shape and movement of the cell'],
            ['Glyoxysome', 'converts stored fat into sugar in germinating seeds', 'Fat-to-sugar conversion in seeds'], ['Chromoplast', 'gives colour to fruits and flowers', 'Colour (carotenoid pigments)'], ['Leucoplast', 'stores starch, oils or proteins', 'Storage of food'],
            ['Cilia', 'are short hair-like projections that help in movement', 'Movement (short, many)'], ['Flagellum', 'is a long whip-like structure for swimming', 'Locomotion (long, few)'], ['Mesosome', 'is an infolding of the membrane in bacteria', 'Respiration and DNA replication in bacteria'],
        ];
        $g['Biology|Cell Organelles'] = self::mix(
            fn () => self::fromTable($organelles, 0, fn ($r) => "Which cell part {$r[1]}?", fn ($r) => "The {$r[0]} {$r[1]}.", 'easy'),
            fn () => self::fromTable($organelles, 2, fn ($r) => "What is the main function of the {$r[0]}?", fn ($r) => "{$r[0]}: ".lcfirst($r[2]).'.', 'medium'),
        );

        $mendel = self::mix(
            function () {
                $loci = self::pick([['A', 'a'], ['B', 'b'], ['C', 'c'], ['D', 'd'], ['E', 'e'], ['F', 'f']]);
                $n = self::r(2, 4);
                $letters = array_slice(['A', 'B', 'C', 'D', 'E', 'F'], 0, $n);
                $het = 0;
                $geno = '';
                foreach ($letters as $L) {
                    $t = self::pick(['het', 'het', 'homD', 'homR']);
                    $geno .= $t === 'het' ? $L.strtolower($L) : ($t === 'homD' ? $L.$L : strtolower($L).strtolower($L));
                    $het += $t === 'het' ? 1 : 0;
                }

                return self::num("How many different types of gametes can an organism with genotype {$geno} produce?", 2 ** $het, [2 * $het ?: 3, 2 ** $n, $het + 1], '', "Each heterozygous gene gives 2 kinds: 2^{$het} = ".(2 ** $het).'.', 'medium');
            },
            function () {
                $cross = self::pick([['Aa', 'Aa'], ['Aa', 'aa'], ['AA', 'aa'], ['Aa', 'AA'], ['AA', 'Aa']]);
                $p = fn ($g, $al) => substr_count($g, $al) / 2;
                $want = self::pick(['AA', 'Aa', 'aa']);
                $pr = match ($want) {
                    'AA' => $p($cross[0], 'A') * $p($cross[1], 'A'),
                    'aa' => $p($cross[0], 'a') * $p($cross[1], 'a'),
                    default => $p($cross[0], 'A') * $p($cross[1], 'a') + $p($cross[0], 'a') * $p($cross[1], 'A'),
                };
                $txt = $pr === 0.0 ? '0' : self::frac((int) round($pr * 4), 4);

                return self::q("In the cross {$cross[0]} × {$cross[1]}, what fraction of offspring will be {$want}?", $txt, array_diff(['0', '1/4', '1/2', '3/4', '1'], [$txt]), 'Use a Punnett square: multiply the chance of each allele from each parent.', 'medium');
            },
            function () {
                $q = self::pick([
                    ['In a dihybrid cross AaBb × AaBb, what fraction shows both dominant traits?', '9/16', ['3/16', '1/16', '1/4'], 'F₂ ratio 9 : 3 : 3 : 1.'],
                    ['In a dihybrid cross AaBb × AaBb, what fraction shows both recessive traits?', '1/16', ['9/16', '3/16', '1/4'], 'Only aabb: (1/4)(1/4) = 1/16.'],
                    ['In a dihybrid cross AaBb × AaBb, what fraction is dominant for A but recessive for b?', '3/16', ['9/16', '1/16', '1/8'], '(3/4)(1/4) = 3/16.'],
                    ['A test cross AaBb × aabb gives which phenotype ratio?', '1 : 1 : 1 : 1', ['9 : 3 : 3 : 1', '3 : 1', '1 : 2 : 1'], 'Each gamete type of AaBb appears in equal numbers.'],
                    ['The F₂ phenotype ratio of a monohybrid cross with complete dominance is', '3 : 1', ['1 : 2 : 1', '9 : 3 : 3 : 1', '1 : 1'], 'Dominant : recessive = 3 : 1.'],
                    ['The F₂ genotype ratio of a monohybrid cross is', '1 : 2 : 1', ['3 : 1', '9 : 3 : 3 : 1', '1 : 1'], 'AA : Aa : aa = 1 : 2 : 1.'],
                    ['In incomplete dominance (e.g. snapdragon flower colour), the F₂ phenotype ratio is', '1 : 2 : 1', ['3 : 1', '9 : 3 : 3 : 1', '1 : 1'], 'The heterozygote has an intermediate phenotype.'],
                    ['In AaBb × AaBb, what fraction of offspring is AABB?', '1/16', ['1/4', '9/16', '1/8'], '(1/4)(1/4) = 1/16.'],
                    ['In AaBb × AaBb, what fraction of offspring is AaBb?', '1/4', ['1/16', '9/16', '1/2'], '(1/2)(1/2) = 1/4.'],
                    ['How many different genotypes appear in the F₂ of a dihybrid cross?', '9', ['4', '16', '3'], '3 genotypes per gene × 3 = 9.'],
                ]);

                return self::q($q[0], $q[1], $q[2], $q[3], 'hard');
            },
            function () {
                $tall = self::pick([300, 600, 750, 900, 1200]);

                return self::num("In the F₂ of a monohybrid cross, {$tall} plants are tall (dominant). About how many dwarf plants are expected?", $tall / 3, [$tall, $tall / 4, $tall * 3], '', "Tall : dwarf = 3 : 1, so dwarf ≈ {$tall}/3 = ".($tall / 3).'.', 'medium');
            },
            fn () => self::facts([
                ['Mendel worked with', 'Garden pea (Pisum sativum)', 'Fruit fly', 'Maize', 'Snapdragon', 'He studied seven pairs of contrasting traits in peas.', 'easy'],
                ['Alternative forms of a gene are called', 'Alleles', 'Chromosomes', 'Genomes', 'Loci', 'Alleles sit at the same locus on homologous chromosomes.', 'easy'],
                ['The law of segregation states that', 'The two alleles separate during gamete formation', 'Genes on different chromosomes are linked', 'One allele always dominates', 'Traits blend in offspring', 'Each gamete gets one allele of each gene.', 'medium'],
                ['ABO blood groups show', 'Codominance and multiple alleles', 'Incomplete dominance', 'Complete dominance only', 'Sex linkage', 'Iᴬ and Iᴮ are codominant; there are three alleles.', 'hard'],
                ['A cross between an F₁ hybrid and the recessive parent is called', 'Test cross', 'Back cross with the dominant parent', 'Reciprocal cross', 'Dihybrid cross', 'It reveals the genotype of the F₁.', 'medium'],
                ['An organism with two identical alleles of a gene (e.g. TT or tt) is', 'Homozygous', 'Heterozygous', 'Hemizygous', 'Polyploid', 'Hetero = two different alleles (Tt).', 'easy'],
                ['The visible or measurable trait of an organism is its', 'Phenotype', 'Genotype', 'Genome', 'Karyotype', 'Genotype is the genetic make-up.', 'easy'],
                ['When one gene affects many traits, it is called', 'Pleiotropy', 'Polygenic inheritance', 'Codominance', 'Epistasis', 'Example: the phenylketonuria gene.', 'hard'],
            ])(self::r(0, 7)),
        );
        $g['Biology|Mendelian Inheritance'] = $mendel;
        $g['Science|Inheritance'] = $mendel;

        $g['Biology|Molecular Basis of Inheritance'] = self::mix(
            function () {
                $a = self::r(10, 40);

                return self::num("A DNA sample has {$a}% adenine. What percentage of it is guanine?", 50 - $a, [$a, 100 - $a, 100 - 2 * $a], '%', "A = T = {$a}%, so G = C = (100 − ".(2 * $a).')/2 = '.(50 - $a).'%.', 'medium');
            },
            function () {
                $seq = implode('', array_map(fn () => self::pick(['A', 'T', 'G', 'C']), range(1, 6)));
                $comp = strtr($seq, ['A' => 'T', 'T' => 'A', 'G' => 'C', 'C' => 'G']);
                $mrna = strtr($comp, ['T' => 'U']);

                return self::q("A DNA template strand reads 3′-{$seq}-5′. What is the mRNA made from it?", "5′-{$mrna}-3′", ["5′-{$comp}-3′", '5′-'.strtr($seq, ['T' => 'U']).'-3′', '5′-'.strrev($mrna).'-3′'], 'mRNA is complementary to the template, with U in place of T.', 'hard');
            },
            function () {
                $n = self::r(10, 300) * 3;

                return self::num("An mRNA coding region (excluding the stop codon) has {$n} nucleotides. How many amino acids does it code for?", $n / 3, [$n, $n / 2, $n / 3 + 1], '', "3 nucleotides per codon: {$n}/3 = ".($n / 3).'.', 'easy');
            },
            function () {
                [$at, $gc] = [self::r(5, 40), self::r(5, 40)];

                return self::num("A double-stranded DNA segment has {$at} A–T pairs and {$gc} G–C pairs. How many hydrogen bonds hold the strands together?", 2 * $at + 3 * $gc, [3 * $at + 2 * $gc, 2 * ($at + $gc), $at + $gc], '', "A–T has 2 and G–C has 3: 2×{$at} + 3×{$gc} = ".(2 * $at + 3 * $gc).'.', 'hard');
            },
            fn () => self::facts([
                ['DNA replication is', 'Semi-conservative', 'Conservative', 'Dispersive', 'Random', 'Meselson and Stahl showed each new DNA keeps one old strand.', 'medium'],
                ['The enzyme that joins Okazaki fragments is', 'DNA ligase', 'DNA polymerase', 'Helicase', 'Primase', 'Ligase seals the gaps in the lagging strand.', 'medium'],
                ['The start codon is', 'AUG', 'UAA', 'UGA', 'UAG', 'AUG codes for methionine and starts translation.', 'easy'],
                ['Which base is found in RNA but not in DNA?', 'Uracil', 'Thymine', 'Adenine', 'Guanine', 'RNA has uracil in place of thymine.', 'easy'],
                ['The central dogma is', 'DNA → RNA → Protein', 'Protein → RNA → DNA', 'RNA → DNA → Protein', 'DNA → Protein → RNA', 'Information flows from DNA to RNA to protein.', 'easy'],
            ])(self::r(0, 4)),
        );

        $g['Biology|Body Fluids & Circulation'] = self::mix(
            function () {
                [$hr, $sv] = [self::r(60, 90), self::pick([60, 65, 70, 75, 80])];

                return self::num("A person's heart rate is {$hr} beats/min and stroke volume is {$sv} mL. What is the cardiac output?", $hr * $sv / 1000, [$hr * $sv, ($hr + $sv) / 10, $hr * $sv / 100], ' L/min', "CO = HR × SV = {$hr} × {$sv} = ".($hr * $sv).' mL/min = '.self::f($hr * $sv / 1000).' L/min.', 'medium');
            },
            function () {
                [$s, $d] = [self::r(110, 140), self::r(70, 90)];

                return self::num("Blood pressure is {$s}/{$d} mmHg. What is the pulse pressure?", $s - $d, [$s + $d, ($s + $d) / 2, $s], ' mmHg', 'Pulse pressure = systolic − diastolic = '.($s - $d).' mmHg.', 'easy');
            },
            function () {
                $hr = self::pick([60, 70, 72, 75, 80]);

                return self::num("If the heart beats {$hr} times per minute, how long is one cardiac cycle?", round(60 / $hr, 2), [round($hr / 60, 2), 0.8, round(60 / $hr, 2) * 2], ' s', "60/{$hr} = ".self::f(60 / $hr).' s.', 'medium');
            },
            fn () => self::fromTable([
                ['SA node', 'is the pacemaker of the heart'], ['AV node', 'delays the impulse before it reaches the ventricles'], ['Bundle of His', 'carries the impulse down the interventricular septum'],
                ['Bicuspid (mitral) valve', 'guards the left atrioventricular opening'], ['Tricuspid valve', 'guards the right atrioventricular opening'], ['Semilunar valves', 'stop blood flowing back from the aorta and pulmonary artery'],
                ['Pulmonary artery', 'carries deoxygenated blood from the heart to the lungs'], ['Pulmonary vein', 'carries oxygenated blood from the lungs to the heart'], ['Erythrocytes', 'carry oxygen using haemoglobin'],
                ['Platelets', 'help in blood clotting'], ['Neutrophils', 'are the most abundant white blood cells and engulf microbes'], ['Lymph', 'returns tissue fluid to the blood and carries fats'],
                ['Plasma', 'is the liquid part of blood, mostly water'], ['Hepatic portal vein', 'carries blood from the intestine to the liver'],
            ], 0, fn ($r) => "Which of these {$r[1]}?", fn ($r) => "The {$r[0]} {$r[1]}.", 'medium'),
            fn () => self::facts([
                ['The universal donor blood group is', 'O negative', 'AB positive', 'A positive', 'B negative', 'O⁻ has no A, B or Rh antigens.', 'medium'],
                ['The universal recipient blood group is', 'AB positive', 'O negative', 'A negative', 'B positive', 'AB⁺ plasma has no anti-A, anti-B or anti-Rh antibodies.', 'medium'],
                ['The "lub" sound of the heart is caused by', 'Closure of the atrioventricular valves', 'Closure of the semilunar valves', 'Opening of the AV valves', 'Contraction of the atria', 'Lub = AV valves closing; dub = semilunar valves closing.', 'hard'],
                ['Human RBCs at maturity lack a', 'Nucleus', 'Cell membrane', 'Haemoglobin', 'Cytoplasm', 'Losing the nucleus leaves more space for haemoglobin.', 'easy'],
                ['Normal blood pressure of a healthy adult is about', '120/80 mmHg', '80/120 mmHg', '140/100 mmHg', '100/60 mmHg', 'Systolic 120 over diastolic 80.', 'easy'],
            ])(self::r(0, 4)),
        );

        $enzymes = [
            ['Salivary amylase', 'Starch', 'Salivary glands', 'Mouth'], ['Pepsin', 'Proteins', 'Gastric glands', 'Stomach'], ['Trypsin', 'Proteins (peptides)', 'Pancreas', 'Small intestine'],
            ['Pancreatic lipase', 'Fats', 'Pancreas', 'Small intestine'], ['Maltase', 'Maltose', 'Intestinal glands', 'Small intestine'], ['Lactase', 'Lactose', 'Intestinal glands', 'Small intestine'],
            ['Sucrase', 'Sucrose', 'Intestinal glands', 'Small intestine'], ['Pancreatic amylase', 'Starch', 'Pancreas', 'Small intestine'], ['Nucleases', 'Nucleic acids', 'Pancreas', 'Small intestine'],
            ['Rennin', 'Milk protein (casein)', 'Gastric glands (infants)', 'Stomach'], ['Chymotrypsin', 'Proteins', 'Pancreas', 'Small intestine'], ['Dipeptidases', 'Dipeptides', 'Intestinal glands', 'Small intestine'],
        ];
        $digestion = self::mix(
            fn () => self::fromTable($enzymes, 1, fn ($r) => "{$r[0]} acts on", fn ($r) => "{$r[0]} digests ".lcfirst($r[1]).'.', 'easy'),
            fn () => self::fromTable($enzymes, 2, fn ($r) => "{$r[0]} is secreted by the", fn ($r) => "{$r[0]} comes from the ".lcfirst($r[2]).'.', 'medium'),
            function () use ($enzymes) {
                $r = self::pick($enzymes);
                $others = array_values(array_filter($enzymes, fn ($x) => $x[1] !== $r[1]));
                shuffle($others);

                return self::q('Which enzyme digests '.lcfirst($r[1]).' in the '.lcfirst($r[3]).'?', $r[0], [$others[0][0], $others[1][0], $others[2][0]], "{$r[0]} digests ".lcfirst($r[1]).' in the '.lcfirst($r[3]).'.', 'medium');
            },
            fn () => self::facts([
                ['Most absorption of digested food takes place in the', 'Small intestine', 'Stomach', 'Large intestine', 'Oesophagus', 'Villi give a huge surface area.', 'easy'],
                ['Bile helps digestion by', 'Emulsifying fats', 'Digesting proteins', 'Killing bacteria only', 'Absorbing water', 'Bile salts break fat into small droplets.', 'easy'],
                ['Bile is made in the', 'Liver', 'Gall bladder', 'Pancreas', 'Stomach', 'It is stored in the gall bladder.', 'easy'],
                ['The finger-like projections of the small intestine are called', 'Villi', 'Alveoli', 'Nephrons', 'Cilia', 'Villi increase the absorbing surface.', 'easy'],
                ['Which hormone stimulates gastric juice secretion?', 'Gastrin', 'Secretin', 'Insulin', 'Glucagon', 'Gastrin is released by the stomach lining.', 'hard'],
                ['Fats are absorbed into the', 'Lacteals (lymph vessels) of villi', 'Blood capillaries directly as fat', 'Large intestine', 'Stomach wall', 'Fatty acids form chylomicrons that enter the lacteals.', 'hard'],
                ['Water is mainly absorbed in the', 'Large intestine', 'Mouth', 'Stomach', 'Oesophagus', 'The colon reabsorbs water.', 'medium'],
                ['The wave-like contraction that moves food along the gut is', 'Peristalsis', 'Osmosis', 'Diffusion', 'Emulsification', 'Muscles in the gut wall contract in waves.', 'easy'],
                ['HCl in the stomach', 'Makes the medium acidic and kills microbes', 'Digests fats', 'Absorbs glucose', 'Makes bile', 'It also activates pepsinogen to pepsin.', 'medium'],
            ])(self::r(0, 8)),
        );
        $g['Biology|Digestion & Absorption'] = $digestion;
        $g['Science|Nutrition'] = self::mix(
            $digestion,
            fn () => self::fromTable([
                ['Green plants', 'Autotrophic'], ['Cuscuta (dodder)', 'Parasitic'], ['Mushroom', 'Saprophytic'], ['Pitcher plant', 'Insectivorous (partly heterotrophic)'], ['Lichen', 'Symbiotic'], ['Amoeba', 'Holozoic'], ['Tapeworm', 'Parasitic'], ['Bread mould', 'Saprophytic'],
            ], 1, fn ($r) => "What is the mode of nutrition of {$r[0]}?", fn ($r) => "{$r[0]}: ".lcfirst($r[1]).' nutrition.', 'easy'),
            fn () => self::facts([
                ['Amoeba takes in food using', 'Pseudopodia', 'Cilia', 'Tentacles', 'Mouth', 'Pseudopodia surround the food to form a food vacuole.', 'easy'],
                ['Organisms that make their own food are called', 'Autotrophs', 'Heterotrophs', 'Saprophytes', 'Parasites', 'Autotrophs use light or chemical energy.', 'easy'],
                ['Which test shows the presence of starch?', 'Iodine turns blue-black', 'Iodine turns red', 'Litmus turns blue', 'Limewater turns milky', 'Starch–iodine complex is blue-black.', 'easy'],
            ])(self::r(0, 2)),
        );

        $photo = self::mix(
            function () {
                $n = self::r(1, 12);
                $what = self::pick([['ATP', 3], ['NADPH', 2]]);

                return self::num("How many {$what[0]} molecules are needed in the Calvin cycle to fix {$n} molecule(s) of CO₂?", $what[1] * $n, [($what[1] === 3 ? 2 : 3) * $n, $n, $what[1] * $n + 1], '', "Each CO₂ needs 3 ATP and 2 NADPH: {$what[1]} × {$n} = ".($what[1] * $n).'.', 'medium');
            },
            function () {
                $k = self::r(1, 6);
                $what = self::pick([['ATP', 18], ['NADPH', 12], ['turns of the Calvin cycle', 6], ['CO₂ molecules', 6]]);

                return self::num("How many {$what[0]} are needed to make {$k} molecule(s) of glucose by the Calvin cycle?", $what[1] * $k, [$what[1] * $k / 2, ($what[1] + 6) * $k, $k], '', "Per glucose: 6 CO₂, 6 turns, 18 ATP, 12 NADPH → {$what[1]} × {$k}.", 'hard');
            },
            fn () => self::fromTable([
                ['Light reaction', 'Thylakoid membranes (grana)'], ['Calvin cycle', 'Stroma of the chloroplast'], ['Photolysis of water', 'Thylakoid lumen (PS II side)'], ['C₄ initial CO₂ fixation', 'Mesophyll cells'], ['C₄ Calvin cycle', 'Bundle sheath cells'],
            ], 1, fn ($r) => "Where does the {$r[0]} take place?", fn ($r) => "{$r[0]}: ".lcfirst($r[1]).'.', 'medium'),
            fn () => self::facts([
                ['The gas released during photosynthesis is', 'Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen', 'O₂ comes from splitting water.', 'easy'],
                ['The oxygen released in photosynthesis comes from', 'Water', 'Carbon dioxide', 'Glucose', 'Chlorophyll', 'Shown using ¹⁸O-labelled water.', 'medium'],
                ['The primary CO₂ acceptor in C₃ plants is', 'RuBP', 'PEP', 'OAA', 'PGA', 'RuBisCO fixes CO₂ onto RuBP.', 'medium'],
                ['The first stable product of the C₃ cycle is', '3-phosphoglyceric acid (PGA)', 'Oxaloacetic acid', 'Glucose', 'RuBP', 'RuBP + CO₂ → 2 PGA.', 'medium'],
                ['The primary CO₂ acceptor in C₄ plants is', 'PEP (phosphoenolpyruvate)', 'RuBP', 'PGA', 'Malic acid', 'PEP carboxylase fixes CO₂ in mesophyll cells.', 'hard'],
                ['The enzyme that fixes CO₂ in the Calvin cycle is', 'RuBisCO', 'PEP carboxylase', 'ATP synthase', 'Amylase', 'Ribulose bisphosphate carboxylase-oxygenase.', 'medium'],
                ['Chlorophyll absorbs mostly', 'Blue and red light', 'Green light', 'Yellow light only', 'Infrared only', 'It reflects green, so leaves look green.', 'easy'],
                ['The reaction centre of photosystem I is', 'P700', 'P680', 'P600', 'P750', 'PS I absorbs best at 700 nm.', 'hard'],
                ['The reaction centre of photosystem II is', 'P680', 'P700', 'P650', 'P720', 'PS II absorbs best at 680 nm.', 'hard'],
                ['Which pigment is the main photosynthetic pigment?', 'Chlorophyll a', 'Carotene', 'Xanthophyll', 'Chlorophyll b', 'Chlorophyll a is in the reaction centres.', 'medium'],
                ['Plants such as maize and sugarcane follow the', 'C₄ pathway', 'C₃ pathway only', 'CAM pathway', 'No carbon fixation', 'They have Kranz anatomy.', 'medium'],
                ['Photorespiration is caused by RuBisCO acting as', 'An oxygenase', 'A carboxylase', 'A kinase', 'A ligase', 'At high O₂ it fixes O₂ instead of CO₂.', 'hard'],
                ['The balanced equation of photosynthesis is', '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O', 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O', '6CO₂ + 6O₂ → C₆H₁₂O₆', 'CO₂ + H₂O → CH₄ + O₂', 'Light energy drives sugar formation.', 'medium'],
                ['Stomata open and close by changes in', 'Turgor of guard cells', 'Root pressure', 'Leaf colour', 'Soil pH', 'Turgid guard cells open the pore.', 'easy'],
                ['Which part of a leaf has the most chloroplasts?', 'Palisade mesophyll', 'Epidermis', 'Xylem', 'Cuticle', 'Palisade cells are packed with chloroplasts.', 'medium'],
                ['Cyclic photophosphorylation produces', 'ATP only', 'ATP and NADPH', 'NADPH only', 'Oxygen and ATP', 'Only PS I is involved, so no NADPH or O₂.', 'hard'],
                ['Factors that limit the rate of photosynthesis include', 'Light, CO₂ and temperature', 'Only soil type', 'Only wind', 'Only the age of the leaf', 'Blackman\'s law of limiting factors.', 'medium'],
                ['Plants store the food made in photosynthesis mainly as', 'Starch', 'Protein', 'Fat', 'Glucose only', 'Glucose is converted to starch for storage.', 'easy'],
            ])(self::r(0, 17)),
        );
        $g['Biology|Photosynthesis'] = $photo;
        $g['Science|Photosynthesis'] = $photo;

        $g['Biology|Transport in Plants'] = self::mix(
            function () {
                [$s, $p] = [-self::r(2, 12) / 10, self::r(0, 8) / 10];

                return self::num('A cell has solute potential '.self::f($s).' MPa and pressure potential '.self::f($p).' MPa. What is its water potential?', $s + $p, [$s - $p, $p - $s, $s], ' MPa', 'ψw = ψs + ψp = '.self::f($s).' + '.self::f($p).' = '.self::f($s + $p).' MPa.', 'medium');
            },
            function () {
                [$a, $b] = [-self::r(1, 9) / 10, -self::r(1, 9) / 10];
                if ($a === $b) {
                    return null;
                }
                $to = $a < $b ? 'From cell B to cell A' : 'From cell A to cell B';

                return self::q('Cell A has water potential '.self::f($a).' MPa and cell B has '.self::f($b).' MPa. In which direction will water move?', $to, [$a < $b ? 'From cell A to cell B' : 'From cell B to cell A', 'No movement', 'Both ways equally'], 'Water moves from higher (less negative) to lower (more negative) water potential.', 'hard');
            },
            fn () => self::fromTable([
                ['Xylem', 'carries water and minerals from roots to leaves'], ['Phloem', 'carries food (sucrose) from leaves to other parts'], ['Stomata', 'are pores through which most transpiration happens'],
                ['Root hairs', 'absorb water from the soil'], ['Casparian strip', 'blocks the apoplast path in the endodermis'], ['Guard cells', 'control the opening of the stomata'],
                ['Hydathodes', 'release liquid water during guttation'], ['Companion cells', 'support sieve tubes in loading sugar'], ['Sieve tube elements', 'are the main conducting cells of phloem'], ['Vessels', 'are dead, hollow water-conducting cells of xylem'],
            ], 0, fn ($r) => "Which of these {$r[1]}?", fn ($r) => "{$r[0]} {$r[1]}.", 'easy'),
            fn () => self::facts([
                ['The loss of water as vapour from aerial parts of plants is', 'Transpiration', 'Guttation', 'Imbibition', 'Plasmolysis', 'Mostly through stomata.', 'easy'],
                ['Loss of water as droplets from leaf margins (early morning) is', 'Guttation', 'Transpiration', 'Bleeding', 'Osmosis', 'Caused by root pressure through hydathodes.', 'medium'],
                ['The ascent of sap is best explained by', 'Cohesion–tension (transpiration pull)', 'Root pressure only', 'Capillarity only', 'Gravity', 'Water columns are pulled up by transpiration.', 'medium'],
                ['Food is transported in phloem according to the', 'Pressure flow (mass flow) hypothesis', 'Cohesion theory', 'Diffusion only', 'Imbibition theory', 'Münch proposed source-to-sink pressure flow.', 'hard'],
                ['A plant cell placed in a hypertonic solution undergoes', 'Plasmolysis', 'Turgidity', 'Bursting', 'No change', 'Water leaves the cell and the membrane shrinks from the wall.', 'medium'],
                ['Swelling of dry seeds in water is due to', 'Imbibition', 'Osmosis only', 'Transpiration', 'Guttation', 'Hydrophilic colloids absorb water.', 'easy'],
                ['Water potential of pure water at standard conditions is', '0', '−1 MPa', '+1 MPa', '100', 'Solutes lower water potential below zero.', 'medium'],
                ['Transpiration increases when', 'Humidity is low and wind is high', 'Humidity is high', 'Stomata are closed', 'Temperature is very low', 'A steeper vapour gradient speeds water loss.', 'medium'],
                ['Water moves through cell walls and spaces between cells by the', 'Apoplast pathway', 'Symplast pathway', 'Phloem', 'Vacuolar pathway', 'The apoplast is the non-living route.', 'hard'],
                ['Water moves through cytoplasm and plasmodesmata by the', 'Symplast pathway', 'Apoplast pathway', 'Xylem vessels only', 'Lenticels', 'The symplast is the living route.', 'hard'],
            ])(self::r(0, 9)),
        );

        /* ---------------------------------------------------- extra generators for the smaller pools */
        $g['Chemistry|Bohr Model'] = self::mix(
            $g['Chemistry|Bohr Model'],
            function () {
                $n = self::r(1, 6);

                return self::num("How much energy is needed to remove the electron of a hydrogen atom from the n = {$n} level?", round(13.6 / ($n * $n), 2), [round(13.6 / $n, 2), round(-13.6 / ($n * $n), 2), 13.6], ' eV', 'Ionisation from level n = 13.6/n² = '.self::f(13.6 / ($n * $n)).' eV.', 'medium');
            },
            function () {
                [$a, $b] = self::pick([[1, 2], [1, 3], [2, 3], [1, 4], [2, 4], [2, 5], [3, 5], [1, 5], [3, 6], [2, 6]]);

                return self::num("What is the ratio of the radius of the n = {$b} orbit to the n = {$a} orbit in hydrogen? (r{$b} : r{$a})", ($b * $b) / ($a * $a), [$b / $a, ($a * $a) / ($b * $b), $b * $b], '', "r ∝ n², so ratio = {$b}²/{$a}² = ".self::f(($b * $b) / ($a * $a)).'.', 'hard');
            },
            function () {
                [$lo, $hi] = self::pick([[1, 5], [2, 5], [3, 5], [2, 6], [3, 6], [4, 5], [1, 6], [4, 6]]);
                $e = 13.6 * (1 / ($lo * $lo) - 1 / ($hi * $hi));

                return self::num("What energy is released when hydrogen's electron drops from n = {$hi} to n = {$lo}?", round($e, 2), [round(13.6 / ($hi * $hi), 2), round(13.6 / ($lo * $lo), 2), round($e * 2, 2)], ' eV', "ΔE = 13.6(1/{$lo}² − 1/{$hi}²) = ".self::f($e).' eV.', 'hard');
            },
            fn () => self::facts([
                ['According to Bohr, the angular momentum of an electron is', 'An integral multiple of h/2π', 'Zero', 'Any value', 'A multiple of h only', 'mvr = nh/2π.', 'medium'],
                ['As n increases in a hydrogen atom, the energy of the electron', 'Increases (becomes less negative)', 'Decreases', 'Stays the same', 'Becomes positive at n = 2', 'Eₙ = −13.6/n² approaches zero.', 'medium'],
                ['The Bohr model fails to explain', 'Spectra of multi-electron atoms', 'The hydrogen spectrum', 'Stability of hydrogen', 'Quantised energy levels', 'It works only for one-electron species.', 'hard'],
            ])(self::r(0, 2)),
        );

        $unpaired = [['H', 1], ['C', 2], ['N', 3], ['O', 2], ['F', 1], ['Ne', 0], ['Na', 1], ['P', 3], ['S', 2], ['Cl', 1], ['Fe', 4], ['Cr', 6], ['Mn', 5], ['Cu', 1], ['Zn', 0], ['Sc', 1], ['Ti', 2], ['V', 3], ['Co', 3], ['Ni', 2], ['Fe³⁺', 5], ['Fe²⁺', 4], ['Cu²⁺', 1], ['Mn²⁺', 5]];
        $g['Chemistry|Quantum Numbers'] = self::mix(
            $g['Chemistry|Quantum Numbers'],
            function () use ($unpaired) {
                $r = self::pick($unpaired);

                return self::num("How many unpaired electrons does {$r[0]} have in its ground state?", $r[1], [$r[1] + 1, abs($r[1] - 2), $r[1] + 2], '', "Fill orbitals by Hund's rule: {$r[0]} has {$r[1]} unpaired electron(s).", 'hard');
            },
            fn () => self::facts([
                ['According to the Aufbau principle, which subshell fills right after 4s?', '3d', '4p', '4d', '5s', 'Order: 4s < 3d < 4p (n + l rule).', 'medium'],
                ['No two electrons in an atom can have all four quantum numbers the same. This is', 'Pauli exclusion principle', 'Hund\'s rule', 'Aufbau principle', 'Heisenberg principle', 'Each orbital holds at most two electrons of opposite spin.', 'easy'],
                ['Electrons fill degenerate orbitals singly first. This is', 'Hund\'s rule', 'Pauli principle', 'Aufbau principle', 'de Broglie relation', 'Maximum multiplicity first.', 'easy'],
                ['The spin quantum number can be', '+½ or −½', '0 or 1', 'Any integer', '+1 or −1', 'Two possible spin orientations.', 'easy'],
                ['The azimuthal quantum number l describes the', 'Shape of the orbital (subshell)', 'Size of the orbital', 'Spin of the electron', 'Orientation only', 'l = 0, 1, 2, 3 → s, p, d, f.', 'easy'],
                ['The magnetic quantum number m describes the', 'Orientation of the orbital in space', 'Energy only', 'Spin', 'Shell number', 'm = −l … +l.', 'medium'],
                ['Chromium (Z = 24) has the configuration', '[Ar] 3d⁵ 4s¹', '[Ar] 3d⁴ 4s²', '[Ar] 3d⁶', '[Ar] 4s² 4p⁴', 'A half-filled d subshell is extra stable.', 'hard'],
                ['Copper (Z = 29) has the configuration', '[Ar] 3d¹⁰ 4s¹', '[Ar] 3d⁹ 4s²', '[Ar] 3d⁸ 4s² 4p¹', '[Ar] 4s² 3d⁹', 'A completely filled d subshell is extra stable.', 'hard'],
            ])(self::r(0, 7)),
        );

        $g['Chemistry|Ionic & Covalent Bonds'] = self::mix(
            $g['Chemistry|Ionic & Covalent Bonds'],
            fn () => self::fromTable([
                ['Sodium', 'Na⁺'], ['Magnesium', 'Mg²⁺'], ['Aluminium', 'Al³⁺'], ['Oxygen', 'O²⁻'], ['Nitrogen', 'N³⁻'], ['Chlorine', 'Cl⁻'], ['Sulphur', 'S²⁻'], ['Calcium', 'Ca²⁺'], ['Potassium', 'K⁺'], ['Fluorine', 'F⁻'],
            ], 1, fn ($r) => "Which ion does {$r[0]} usually form in ionic compounds?", fn ($r) => "{$r[0]} gains or loses electrons to reach a noble-gas configuration: {$r[1]}.", 'easy'),
            fn () => self::fromTable([
                ['Magnesium and chlorine', 'MgCl₂'], ['Aluminium and oxygen', 'Al₂O₃'], ['Calcium and nitrogen', 'Ca₃N₂'], ['Sodium and sulphur', 'Na₂S'], ['Potassium and oxygen', 'K₂O'],
                ['Aluminium and chlorine', 'AlCl₃'], ['Magnesium and oxygen', 'MgO'], ['Calcium and fluorine', 'CaF₂'], ['Lithium and nitrogen', 'Li₃N'], ['Barium and chlorine', 'BaCl₂'], ['Magnesium and nitrogen', 'Mg₃N₂'], ['Aluminium and sulphur', 'Al₂S₃'],
            ], 1, fn ($r) => "What is the formula of the ionic compound formed by {$r[0]}?", fn ($r) => "Balance the ion charges: {$r[1]}.", 'medium'),
            fn () => self::fromTable([
                ['Carbon', '4'], ['Nitrogen', '5'], ['Oxygen', '6'], ['Fluorine', '7'], ['Sodium', '1'], ['Magnesium', '2'], ['Aluminium', '3'], ['Silicon', '4'], ['Phosphorus', '5'], ['Sulphur', '6'], ['Chlorine', '7'], ['Neon', '8'],
            ], 1, fn ($r) => "How many valence electrons does an atom of {$r[0]} have?", fn ($r) => "{$r[0]} has {$r[1]} electrons in its outer shell.", 'easy'),
        );

        $mendelMore = function () {
            $k = self::r(2, 3);
            $letters = array_slice(['A', 'B', 'C'], 0, $k);
            $types = ['AA' => [1, 0], 'Aa' => [0.5, 0.5], 'aa' => [0, 1]];
            $p1 = $p2 = '';
            $prob = 1.0;
            $want = self::pick(['recessive', 'dominant']);
            foreach ($letters as $L) {
                $g1 = self::pick(['Aa', 'Aa', 'AA', 'aa']);
                $g2 = self::pick(['Aa', 'Aa', 'aa']);
                $p1 .= strtr($g1, ['A' => $L, 'a' => strtolower($L)]);
                $p2 .= strtr($g2, ['A' => $L, 'a' => strtolower($L)]);
                $rec = $types[$g1][1] * $types[$g2][1];
                $prob *= $want === 'recessive' ? $rec : 1 - $rec;
            }
            $den = 4 ** $k;
            $num = (int) round($prob * $den);
            $ans = $num === 0 ? '0' : self::frac($num, $den);
            $alts = ['1/'.$den, '1/'.(2 ** $k), self::frac(min($den, $num + 1), $den), self::frac(max(1, $den - $num), $den), '1/2'];

            return self::q("In the cross {$p1} × {$p2} (independent genes, complete dominance), what fraction of offspring show the {$want} phenotype for every gene?", $ans, $alts, 'Work out each gene separately, then multiply the probabilities.', 'hard');
        };
        $children = function () {
            $n = self::r(2, 5);
            $who = self::pick(['boys', 'girls']);

            return self::q("A couple plans {$n} children. What is the probability that all of them are {$who}?", '1/'.(2 ** $n), ['1/'.(2 * $n), '1/2', "1/{$n}"], "Each birth is independent with probability 1/2: (1/2)^{$n} = 1/".(2 ** $n).'.', 'medium');
        };
        $xLinked = fn () => self::facts([
            ['A carrier mother (XᶜX) and a normal father (XY): what fraction of their sons may be colour-blind?', '1/2', '0', '1/4', 'All', 'Sons get X from the mother: half get Xᶜ.', 'hard'],
            ['A colour-blind father (XᶜY) and a normal (non-carrier) mother: their daughters will be', 'All carriers', 'All colour-blind', 'All normal non-carriers', 'Half colour-blind', 'Every daughter gets the father\'s Xᶜ.', 'hard'],
            ['Haemophilia and colour blindness are examples of', 'X-linked recessive disorders', 'Autosomal dominant disorders', 'Y-linked disorders', 'Chromosomal aneuploidy', 'The genes lie on the X chromosome.', 'medium'],
            ['How many phenotypes appear in the F₂ of a trihybrid cross (complete dominance)?', '8', '27', '64', '16', '2 × 2 × 2 = 8 phenotypes.', 'hard'],
            ['How many genotypes appear in the F₂ of a trihybrid cross?', '27', '8', '64', '9', '3 × 3 × 3 = 27 genotypes.', 'hard'],
            ['Sickle-cell anaemia is', 'An autosomal recessive disorder', 'X-linked dominant', 'Caused by an extra chromosome', 'Y-linked', 'HbˢHbˢ individuals are affected.', 'medium'],
            ['Down syndrome is caused by', 'An extra copy of chromosome 21', 'Loss of the X chromosome', 'A single gene mutation on X', 'An extra Y chromosome', 'Trisomy 21.', 'medium'],
            ['When two genes on the same chromosome tend to be inherited together, it is called', 'Linkage', 'Segregation', 'Dominance', 'Mutation', 'Morgan showed linkage in Drosophila.', 'medium'],
            ['Genes that show the law of independent assortment are usually on', 'Different chromosomes', 'The same chromosome close together', 'The Y chromosome only', 'Mitochondrial DNA', 'Unlinked genes assort independently.', 'hard'],
            ['Mendel\'s law of dominance says that in a heterozygote', 'Only one allele (the dominant one) is expressed', 'Both alleles blend', 'Neither allele is expressed', 'The recessive allele disappears forever', 'The recessive trait reappears in F₂.', 'easy'],
        ])(self::r(0, 9));
        $g['Biology|Mendelian Inheritance'] = self::mix($mendel, $mendelMore, $children, $xLinked);
        $g['Science|Inheritance'] = self::mix($mendel, $mendelMore, $children, $xLinked, fn () => self::facts([
            ['The physical and functional unit of heredity is the', 'Gene', 'Cell', 'Ribosome', 'Nucleus', 'Genes are segments of DNA.', 'easy'],
            ['Human males have the sex chromosomes', 'XY', 'XX', 'YY', 'XO', 'Females are XX.', 'easy'],
            ['The sex of a human child is decided by', 'The father\'s sperm (X or Y)', 'The mother\'s egg', 'The environment', 'Chance alone', 'Eggs always carry X; sperm carry X or Y.', 'easy'],
            ['Variations are important because they', 'Help species survive changing environments', 'Always harm the organism', 'Stop evolution', 'Make all offspring identical', 'Variation is the raw material for natural selection.', 'medium'],
        ])(self::r(0, 3)));

        $g['Biology|Digestion & Absorption'] = self::mix(
            $digestion,
            fn () => self::fromTable([
                ['Liver', 'produces bile'], ['Pancreas', 'secretes pancreatic juice and the hormone insulin'], ['Gall bladder', 'stores and concentrates bile'], ['Stomach', 'begins protein digestion with pepsin'],
                ['Large intestine', 'absorbs most of the remaining water'], ['Salivary glands', 'secrete saliva containing amylase'], ['Oesophagus', 'carries food from the pharynx to the stomach'], ['Duodenum', 'receives bile and pancreatic juice'],
                ['Rectum', 'stores faeces before they are passed out'], ['Epiglottis', 'stops food from entering the windpipe'], ['Ileum', 'is the longest part of the small intestine, where most absorption happens'], ['Pyloric sphincter', 'controls the flow of food from the stomach into the duodenum'],
            ], 0, fn ($r) => "Which part of the digestive system {$r[1]}?", fn ($r) => "The {$r[0]} {$r[1]}.", 'easy'),
            fn () => self::facts([
                ['The end product of protein digestion is', 'Amino acids', 'Glucose', 'Fatty acids', 'Glycerol only', 'Proteins → peptides → amino acids.', 'easy'],
                ['The end products of fat digestion are', 'Fatty acids and glycerol', 'Amino acids', 'Glucose', 'Peptides', 'Lipase splits fats into fatty acids and glycerol.', 'easy'],
                ['Starch is finally digested into', 'Glucose', 'Amino acids', 'Fatty acids', 'Sucrose', 'Amylase and maltase break starch down to glucose.', 'easy'],
                ['Pepsin is secreted in the inactive form', 'Pepsinogen', 'Trypsinogen', 'Prolactin', 'Chymotrypsin', 'HCl converts pepsinogen to pepsin.', 'medium'],
                ['Trypsinogen is activated to trypsin by', 'Enterokinase', 'HCl', 'Bile', 'Pepsin', 'Enterokinase from the intestinal mucosa activates it.', 'hard'],
                ['Glucose and amino acids are absorbed into the', 'Blood capillaries of the villi', 'Lacteals', 'Stomach lining', 'Large intestine', 'They pass into blood and reach the liver.', 'medium'],
                ['The human dental formula (adult, half of one jaw: upper/lower) is', '2123/2123', '2122/2122', '2023/2023', '1123/1123', 'Incisors 2, canine 1, premolars 2, molars 3.', 'hard'],
                ['The gastric glands cells that secrete HCl are', 'Parietal (oxyntic) cells', 'Chief (peptic) cells', 'Goblet cells', 'Kupffer cells', 'Chief cells secrete pepsinogen.', 'hard'],
                ['Vitamin K is made in the human gut by', 'Bacteria in the large intestine', 'The stomach lining', 'The liver', 'Salivary glands', 'Gut bacteria synthesise vitamin K and some B vitamins.', 'medium'],
                ['Jaundice is linked mainly to a problem with the', 'Liver', 'Stomach', 'Pancreas', 'Large intestine', 'Bile pigments build up in the blood.', 'medium'],
            ])(self::r(0, 9)),
        );

        return $g;
    }

    /* ---------------------------------------------------- formatting helpers */

    /** ax² + bx + c with clean signs, e.g. "x² − 5x + 6". */
    private static function quad(int $a, int $b, int $c): string
    {
        $s = ($a === 1 ? '' : ($a === -1 ? '−' : $a)).'x²';
        if ($b !== 0) {
            $s .= ($b < 0 ? ' − ' : ' + ').(abs($b) === 1 ? '' : abs($b)).'x';
        }
        if ($c !== 0) {
            $s .= ($c < 0 ? ' − ' : ' + ').abs($c);
        }

        return $s;
    }

    private static function sup(int $n): string
    {
        return strtr((string) $n, ['0' => '⁰', '1' => '¹', '2' => '²', '3' => '³', '4' => '⁴', '5' => '⁵', '6' => '⁶', '7' => '⁷', '8' => '⁸', '9' => '⁹']);
    }

    private static function medianOf(array $v): float
    {
        sort($v);
        $n = count($v);

        return $n % 2 ? $v[intdiv($n, 2)] : ($v[$n / 2 - 1] + $v[$n / 2]) / 2;
    }
}
