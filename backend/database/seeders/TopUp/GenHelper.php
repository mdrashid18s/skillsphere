<?php

namespace Database\Seeders\TopUp;

/**
 * Shared deterministic question-generation helpers.
 * Every generator returns ['t' => text, 'o' => [correct, w1, w2, w3], 'e' => explanation, 'd' => easy|medium|hard].
 */
final class GenHelper
{
    public static function r(int $a, int $b): int
    {
        return $a >= $b ? $a : mt_rand($a, $b);
    }

    public static function pick(array $a): mixed
    {
        return $a[array_rand($a)];
    }

    public static function f(float $x, int $dp = 2): string
    {
        if (abs($x - round($x)) < 1e-9) {
            return (string) (int) round($x);
        }
        $s = rtrim(rtrim(number_format($x, $dp, '.', ''), '0'), '.');

        return $s === '-0' ? '0' : $s;
    }

    public static function gcd(int $a, int $b): int
    {
        return $b === 0 ? abs($a) : self::gcd($b, $a % $b);
    }

    public static function frac(int $a, int $b): string
    {
        if ($b === 0) {
            return '0';
        }
        if ($b < 0) {
            $a = -$a;
            $b = -$b;
        }
        $g = self::gcd($a, $b);
        $a = intdiv($a, $g);
        $b = intdiv($b, $g);

        return $b === 1 ? (string) $a : "{$a}/{$b}";
    }

    public static function quad(int $a, int $b, int $c): string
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

    public static function sup(int $n): string
    {
        return strtr((string) $n, ['0' => '⁰', '1' => '¹', '2' => '²', '3' => '³', '4' => '⁴', '5' => '⁵', '6' => '⁶', '7' => '⁷', '8' => '⁸', '9' => '⁹', '-' => '⁻']);
    }

    public static function medianOf(array $v): float
    {
        sort($v);
        $n = count($v);

        return $n % 2 ? (float) $v[intdiv($n, 2)] : ($v[$n / 2 - 1] + $v[$n / 2]) / 2.0;
    }

    public static function norm(string $t): string
    {
        return mb_strtolower(preg_replace('/\s+/u', ' ', trim($t)));
    }

    /** Build a question with 4 guaranteed unique options (correct answer at index 0). */
    public static function q(string $text, string $ans, array $wrongs, string $exp, string $diff = 'medium'): array
    {
        $opts = [trim($ans)];
        foreach ($wrongs as $w) {
            $w = trim((string) $w);
            if ($w !== '' && ! in_array($w, $opts, true)) {
                $opts[] = $w;
            }
            if (count($opts) === 4) {
                break;
            }
        }
        $fallbacks = ['None of these', 'Cannot be determined', 'Both (A) and (B)', 'Zero', '1', '2', 'All of the above'];
        foreach ($fallbacks as $fb) {
            if (count($opts) === 4) {
                break;
            }
            if (! in_array($fb, $opts, true)) {
                $opts[] = $fb;
            }
        }
        for ($k = 1; count($opts) < 4; $k++) {
            $cand = "Option {$k}";
            if (! in_array($cand, $opts, true)) {
                $opts[] = $cand;
            }
        }

        return ['t' => $text, 'o' => array_slice($opts, 0, 4), 'e' => $exp, 'd' => $diff];
    }

    /** Numerical question with clean formatting and distinct distractors. */
    public static function num(string $text, float|int $ans, array $wrongs, string $unit, string $exp, string $diff = 'medium', int $dp = 2): array
    {
        $ansStr = self::f((float) $ans, $dp).$unit;
        $opts = [$ansStr];
        foreach ($wrongs as $w) {
            $s = self::f((float) $w, $dp).$unit;
            if (! in_array($s, $opts, true)) {
                $opts[] = $s;
            }
            if (count($opts) === 4) {
                break;
            }
        }
        $step = abs((float) $ans) >= 10 ? max(1, (int) round(abs((float) $ans) * 0.2)) : 1;
        for ($k = 1; count($opts) < 4; $k++) {
            $cand = self::f((float) $ans + ($k % 2 ? $k : -$k) * $step, $dp).$unit;
            if (! in_array($cand, $opts, true)) {
                $opts[] = $cand;
            }
        }

        return ['t' => $text, 'o' => array_slice($opts, 0, 4), 'e' => $exp, 'd' => $diff];
    }

    /** Round-robin / mixed dispatcher over multiple generator callables. */
    public static function mix(callable ...$fns): callable
    {
        return function (int $i) use ($fns): ?array {
            $cnt = count($fns);
            $idx = $i % $cnt;
            $fn = $fns[$idx];

            return $fn(intdiv($i, $cnt));
        };
    }

    /**
     * Build a generator from an indexed list of explicit MCQs:
     * each entry = [question, correct, w1, w2, w3, explanation, difficulty].
     */
    public static function factList(array $items): callable
    {
        return function (int $i) use ($items): ?array {
            $n = count($items);
            if ($i >= $n || $n === 0) {
                return null;
            }
            $row = $items[$i];

            return self::q($row[0], $row[1], [$row[2], $row[3], $row[4]], $row[5], $row[6] ?? 'medium');
        };
    }

    /**
     * Generates up to 3*N distinct questions from a table of [term, definition/fact, category/context, extra/example, diff?].
     * Angle 0: "Which of the following correctly describes/matches {term}?" -> definition
     * Angle 1: "Identify the term/concept that {definition_clause}:" -> term
     * Angle 2: "In {context}, which statement about {term} is accurate?" -> extra/application
     */
    public static function conceptBank(string $scopeLabel, array $entries): callable
    {
        $pool = [];
        $n = count($entries);
        if ($n < 4) {
            return fn () => null;
        }

        // Collect all terms, defs, extras for crisp realistic distractors
        $terms = array_column($entries, 0);
        $defs = array_column($entries, 1);
        $extras = array_map(fn ($e) => $e[2] ?? '', $entries);

        foreach ($entries as $idx => $e) {
            $term = $e[0];
            $def = $e[1];
            $extra = $e[2] ?? '';
            $diff = $e[3] ?? ($idx % 3 === 0 ? 'easy' : ($idx % 3 === 1 ? 'medium' : 'hard'));

            // Angle 1: Given term, pick definition
            $wDefs = [];
            for ($k = 1; count($wDefs) < 3 && $k < $n; $k++) {
                $cand = $defs[($idx + $k * 3 + 1) % $n];
                if ($cand !== $def && ! in_array($cand, $wDefs, true)) {
                    $wDefs[] = $cand;
                }
            }
            $pool[] = self::q(
                "In {$scopeLabel}, what does \"{$term}\" refer to?",
                $def,
                $wDefs,
                "{$term}: {$def}".($extra ? " ({$extra})" : '.'),
                $diff
            );

            // Angle 2: Given definition, pick term
            $wTerms = [];
            for ($k = 1; count($wTerms) < 3 && $k < $n; $k++) {
                $cand = $terms[($idx + $k * 2 + 1) % $n];
                if ($cand !== $term && ! in_array($cand, $wTerms, true)) {
                    $wTerms[] = $cand;
                }
            }
            $defLower = lcfirst(rtrim($def, '.'));
            $pool[] = self::q(
                "Which of the following in {$scopeLabel} is defined as: {$defLower}?",
                $term,
                $wTerms,
                "{$term} matches this description: {$def}".($extra ? " — {$extra}." : '.'),
                $diff === 'easy' ? 'medium' : $diff
            );

            // Angle 3 (if extra/application provided and unique)
            if ($extra !== '') {
                $wEx = [];
                for ($k = 1; count($wEx) < 3 && $k < $n; $k++) {
                    $cand = $extras[($idx + $k * 5 + 1) % $n];
                    if ($cand !== '' && $cand !== $extra && ! in_array($cand, $wEx, true)) {
                        $wEx[] = $cand;
                    }
                }
                if (count($wEx) >= 3) {
                    $pool[] = self::q(
                        "Which key rule, example or property applies to {$term} ({$scopeLabel})?",
                        $extra,
                        $wEx,
                        "For {$term}: {$extra} ({$def}).",
                        $diff === 'easy' ? 'medium' : 'hard'
                    );
                    $pool[] = self::q(
                        "Which {$scopeLabel} concept combines these features: {$defLower} ({$extra})?",
                        $term,
                        $wTerms,
                        "{$term}: {$def} — {$extra}.",
                        $diff === 'easy' ? 'medium' : 'hard'
                    );
                }
            }
        }

        return function (int $i) use ($pool): ?array {
            return $pool[$i] ?? null;
        };
    }

    /** Combine multiple callables sequentially/exhaustively so every question from each source is yielded. */
    public static function chain(callable ...$sources): callable
    {
        return function (int $i) use ($sources): ?array {
            // Interleave cleanly by calling round-robin with local index
            $cnt = count($sources);
            $src = $sources[$i % $cnt];
            $localIdx = intdiv($i, $cnt);

            return $src($localIdx);
        };
    }

    /** Pick from a table of rows where col $ansCol is the answer (uses cols 2..4 if 5+ cols exist and $ansCol === 1). */
    public static function fromTable(array $rows, int $ansCol, callable $qFn, callable $eFn, string $diff = 'medium'): callable
    {
        return function (int $i) use ($rows, $ansCol, $qFn, $eFn, $diff): ?array {
            $n = count($rows);
            if ($n < 4 || $i >= $n) {
                return null;
            }
            $row = $rows[$i];
            $ans = (string) $row[$ansCol];
            $wrongs = [];
            if ($ansCol === 1 && count($row) >= 5) {
                $wrongs = [(string) $row[2], (string) $row[3], (string) $row[4]];
            } else {
                for ($k = 1; count($wrongs) < 3 && $k < $n; $k++) {
                    $cand = (string) $rows[($i + $k * 3 + 1) % $n][$ansCol];
                    if ($cand !== $ans && ! in_array($cand, $wrongs, true)) {
                        $wrongs[] = $cand;
                    }
                }
            }

            return self::q($qFn($row, $i), $ans, $wrongs, $eFn($row, $i), $diff);
        };
    }

    /** Bidirectional generator from a pair table [col0, col1, ...] yielding 2*N distinct questions. */
    public static function dualTable(array $rows, callable $qFwdFn, callable $qRevFn, callable $eFn, string $diff = 'easy'): callable
    {
        return function (int $i) use ($rows, $qFwdFn, $qRevFn, $eFn, $diff): ?array {
            $n = count($rows);
            if ($n < 4 || $i >= 2 * $n) {
                return null;
            }
            $idx = $i % $n;
            $rev = $i >= $n;
            $row = $rows[$idx];
            $ansCol = $rev ? 0 : 1;
            $ans = (string) $row[$ansCol];
            $wrongs = [];
            if (! $rev && count($row) >= 5) {
                $wrongs = [(string) $row[2], (string) $row[3], (string) $row[4]];
            } else {
                for ($k = 1; count($wrongs) < 3 && $k < $n; $k++) {
                    $cand = (string) $rows[($idx + $k * 3 + 1) % $n][$ansCol];
                    if ($cand !== $ans && ! in_array($cand, $wrongs, true)) {
                        $wrongs[] = $cand;
                    }
                }
            }

            return self::q($rev ? $qRevFn($row, $i) : $qFwdFn($row, $i), $ans, $wrongs, $eFn($row, $i), $diff);
        };
    }
}
