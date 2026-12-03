<?php

namespace Database\Seeders\TopUp;

use Database\Seeders\TopUp\GenHelper as G;

/** Generators for all 106 missing Mathematics subtopics (Class 1–12 & Entrance Exams). */
final class MathGenerators
{
    /** @return array<string, callable(int): ?array> */
    public static function all(): array
    {
        $g = [];

        /* ========================================================= PRIMARY (1-5) */
        $g['Mathematics|Single & Double Digit Addition'] = function () {
            $a = G::r(4, 89);
            $b = G::r(3, 89);
            $diff = ($a < 10 && $b < 10) ? 'easy' : (($a % 10 + $b % 10 < 10) ? 'medium' : 'hard');

            return G::num("Find the sum: {$a} + {$b} =", $a + $b, [$a + $b + 10, $a + $b - 1, $a + $b + 1, abs($a - $b)], '', "{$a} + {$b} = ".($a + $b).'.', $diff);
        };

        $g['Mathematics|Mental Math Strategies'] = G::mix(
            function () {
                $a = G::r(11, 79);
                $b = G::pick([9, 19, 29, 11, 21, 99]);

                return G::num("Use mental math (make tens): {$a} + {$b} =", $a + $b, [$a + $b + 1, $a + $b - 1, $a + $b + 10], '', "Round {$b} to the nearest ten and adjust: {$a} + {$b} = ".($a + $b).'.', 'easy');
            },
            function () {
                $n = G::r(12, 95);

                return G::num("What is double of {$n}?", 2 * $n, [2 * $n + 2, 2 * $n - 2, $n + 10], '', "Double of {$n} = {$n} + {$n} = ".(2 * $n).'.', 'easy');
            },
            function () {
                $a = G::r(20, 90);

                return G::num("What number added to {$a} makes 100?", 100 - $a, [100 - $a + 10, 100 - $a - 1, $a], '', "100 − {$a} = ".(100 - $a).'.', 'medium');
            },
            function () {
                $a = G::r(12, 45);
                $b = 100 - $a;
                $c = G::r(15, 65);

                return G::num("Group friendly numbers to add: {$a} + {$c} + {$b} =", 100 + $c, [100 + $c + 10, $a + $c, 100 + $c - 10], '', "({$a} + {$b}) + {$c} = 100 + {$c} = ".(100 + $c).'.', 'hard');
            },
        );

        $g['Mathematics|Subtraction with Word Problems'] = G::mix(
            function () {
                $tot = G::r(25, 95);
                $used = G::r(7, $tot - 3);
                $item = G::pick(['marbles', 'pencils', 'stickers', 'apples', 'books', 'toffees']);

                return G::num("Riya had {$tot} {$item}. She gave {$used} {$item} to her friend. How many {$item} are left?", $tot - $used, [$tot + $used, $tot - $used + 1, $tot - $used - 10], '', "{$tot} − {$used} = ".($tot - $used)." {$item}.", 'easy');
            },
            function () {
                $a = G::r(120, 480);
                $b = G::r(35, $a - 20);

                return G::num("A school library has {$a} storybooks. {$b} books are issued to students. How many remain on the shelves?", $a - $b, [$a + $b, $a - $b + 10, $a - $b - 10], '', "{$a} − {$b} = ".($a - $b).' books.', 'medium');
            },
            function () {
                $need = G::r(150, 500);
                $have = G::r(45, $need - 15);

                return G::num("A toy costs ₹{$need}. Aarav has ₹{$have}. How much more money does he need?", $need - $have, [$need + $have, $need - $have + 10, $need - $have - 5], '', "₹{$need} − ₹{$have} = ₹".($need - $have).'.', 'hard');
            },
        );

        $g['Mathematics|Comparing & Ordering Numbers'] = G::mix(
            function () {
                $nums = [];
                while (count($nums) < 4) {
                    $nums[G::r(10, 999)] = true;
                }
                $vals = array_keys($nums);
                $big = G::r(0, 1) === 1;
                $ans = $big ? max($vals) : min($vals);
                $wrongs = array_values(array_diff($vals, [$ans]));

                return G::q('Which is the '.($big ? 'greatest' : 'smallest').' number among '.implode(', ', $vals).'?', (string) $ans, array_map('strval', $wrongs), "{$ans} is the ".($big ? 'largest' : 'smallest').' value.', 'easy');
            },
            function () {
                $a = G::r(100, 950);
                $b = $a + G::pick([-30, -5, 5, 30, 100]);
                $sym = $a > $b ? '>' : '<';

                return G::q("Choose the correct symbol: {$a} ___ {$b}", $sym, [$sym === '>' ? '<' : '>', '=', '≠'], "{$a} is ".($sym === '>' ? 'greater' : 'less')." than {$b}, so {$a} {$sym} {$b}.", 'medium');
            },
            function () {
                $a = G::r(100, 400);
                $b = G::r(401, 700);
                $c = G::r(701, 999);
                $asc = "{$a}, {$b}, {$c}";

                return G::q("Which list shows {$b}, {$c}, {$a} in ascending (smallest to largest) order?", $asc, ["{$c}, {$b}, {$a}", "{$b}, {$a}, {$c}", "{$a}, {$c}, {$b}"], "Ascending order goes from smallest ({$a}) to largest ({$c}): {$asc}.", 'hard');
            },
        );

        $g['Mathematics|Counting & Number Names'] = G::mix(
            function () {
                $n = G::r(11, 99);
                $tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
                $ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
                $teens = [11 => 'Eleven', 12 => 'Twelve', 13 => 'Thirteen', 14 => 'Fourteen', 15 => 'Fifteen', 16 => 'Sixteen', 17 => 'Seventeen', 18 => 'Eighteen', 19 => 'Nineteen'];
                $name = $n < 20 ? $teens[$n] : trim($tens[intdiv($n, 10)].' '.$ones[$n % 10]);

                return G::num("What numeral represents \"{$name}\"?", $n, [$n + 10, $n + 1, ($n % 10) * 10 + intdiv($n, 10)], '', "\"{$name}\" is written as {$n}.", 'easy');
            },
            function () {
                $n = G::r(101, 998);
                $after = G::r(0, 1) === 1;
                $ans = $after ? $n + 1 : $n - 1;

                return G::num('What number comes just '.($after ? 'after' : 'before')." {$n}?", $ans, [$n + ($after ? -1 : 1), $n + 10, $n - 10], '', ($after ? "{$n} + 1" : "{$n} − 1")." = {$ans}.", 'medium');
            },
            function () {
                $step = G::pick([2, 5, 10]);
                $start = G::r(1, 10) * $step;
                $ans = $start + 3 * $step;

                return G::num("Skip counting by {$step}s: {$start}, ".($start + $step).', '.($start + 2 * $step).', ___', $ans, [$ans + 1, $ans + $step, $ans - 1], '', "Add {$step} each time: ".($start + 2 * $step)." + {$step} = {$ans}.", 'hard');
            },
        );

        $g['Mathematics|Place Value & Face Value'] = G::mix(
            function () {
                $d1 = G::r(1, 9);
                $d2 = G::r(0, 9);
                $d3 = G::r(1, 9);
                $n = $d1 * 100 + $d2 * 10 + $d3;
                $place = G::pick([0, 2]);
                $digit = $place === 2 ? $d1 : $d3;
                $pv = $place === 2 ? $d1 * 100 : $d3;

                return G::num("In the number {$n}, what is the place value of the digit {$digit}?", $pv, [$digit * 10, $place === 2 ? $digit : $digit * 100, $d2 * 10 ?: 10], '', "{$digit} is in the ".($place === 2 ? 'hundreds' : 'ones')." place, so its place value is {$pv}.", 'easy');
            },
            function () {
                $d1 = G::r(1, 9);
                $d2 = G::r(1, 9);
                $d3 = G::r(1, 9);
                if ($d1 === $d2 || $d2 === $d3 || $d1 === $d3) {
                    $d2 = ($d1 % 9) + 1;
                    $d3 = ($d2 % 9) + 1;
                }
                $n = $d1 * 100 + $d2 * 10 + $d3;

                return G::num("What is the face value of {$d1} in {$n}?", $d1, [$d1 * 100, $d1 * 10, $d2], '', "The face value of a digit is the digit itself ({$d1}).", 'medium');
            },
            function () {
                $h = G::r(1, 9);
                $t = G::r(1, 9);
                $o = G::r(1, 9);
                $n = $h * 100 + $t * 10 + $o;

                return G::num("Which number equals {$h}00 + {$t}0 + {$o}?", $n, [$h * 100 + $o * 10 + $t, $t * 100 + $h * 10 + $o, $n + 10], '', "{$h} hundreds + {$t} tens + {$o} ones = {$n}.", 'hard');
            },
        );

        $g['Mathematics|Days, Weeks & Reading Clocks'] = G::mix(
            function () {
                $w = G::r(2, 12);

                return G::num("How many days are there in {$w} weeks?", $w * 7, [$w * 5, $w * 6, $w * 10], ' days', "1 week = 7 days, so {$w} × 7 = ".($w * 7).' days.', 'easy');
            },
            function () {
                $h = G::r(1, 11);
                $m = G::pick([0, 15, 30, 45]);
                $minHand = intdiv($m, 5) ?: 12;
                $ans = sprintf('%d:%02d', $h, $m);

                return G::q("The hour hand is near {$h} and the minute hand points to {$minHand}. What time is it?", $ans, [sprintf('%d:%02d', $h, ($m + 15) % 60), sprintf('%d:%02d', ($h % 12) + 1, $m), sprintf('%d:%02d', $minHand, $h * 5 % 60)], "Minute hand at {$minHand} means {$m} minutes past {$h}: {$ans}.", 'medium');
            },
            function () {
                $days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
                $i = G::r(0, 6);
                $add = G::r(2, 5);
                $ans = $days[($i + $add) % 7];

                return G::q("If today is {$days[$i]}, what day will it be {$add} days later?", $ans, [$days[($i + $add + 1) % 7], $days[($i + $add + 6) % 7], $days[($i + 1) % 7]], "Count {$add} days forward from {$days[$i]}: {$ans}.", 'hard');
            },
        );

        $g['Mathematics|Measuring Length & Weight'] = G::mix(
            function () {
                $m = G::r(2, 25);

                return G::num("Convert {$m} metres into centimetres:", $m * 100, [$m * 10, $m * 1000, $m + 100], ' cm', "1 m = 100 cm, so {$m} m = ".($m * 100).' cm.', 'easy');
            },
            function () {
                $kg = G::r(2, 15);
                $g = G::pick([250, 500, 750]);

                return G::num("Convert {$kg} kg {$g} g into grams:", $kg * 1000 + $g, [$kg * 100 + $g, $kg * 1000 + $g * 10, $kg + $g], ' g', "{$kg} × 1000 + {$g} = ".($kg * 1000 + $g).' g.', 'medium');
            },
            function () {
                $a = G::r(3, 12);
                $b = G::r(15, 75) * 10;

                return G::num("A ribbon is {$a} m long. If {$b} cm is cut off, how many cm remain?", $a * 100 - $b, [$a * 10 - $b, $a * 100 + $b, $a * 1000 - $b], ' cm', "{$a} m = ".($a * 100).' cm. Remaining = '.($a * 100)." − {$b} = ".($a * 100 - $b).' cm.', 'hard');
            },
        );

        $g['Mathematics|Money & Currency Calculations'] = G::mix(
            function () {
                $r = G::r(2, 20);

                return G::num("How many paise are there in ₹{$r}?", $r * 100, [$r * 10, $r * 1000, $r + 100], ' paise', "₹1 = 100 paise, so ₹{$r} = ".($r * 100).' paise.', 'easy');
            },
            function () {
                $a = G::r(15, 85);
                $b = G::r(12, 65);

                return G::num("An eraser costs ₹{$a} and a notebook costs ₹{$b}. What is the total cost?", $a + $b, [$a + $b + 10, abs($a - $b), $a + $b - 5], '', "₹{$a} + ₹{$b} = ₹".($a + $b).'.', 'medium');
            },
            function () {
                $paid = G::pick([100, 200, 500]);
                $spent = G::r(35, $paid - 15);

                return G::num("Meera pays ₹{$paid} for a book costing ₹{$spent}. How much change should she get back?", $paid - $spent, [$paid - $spent + 10, $paid - $spent - 10, $spent], '', "Change = ₹{$paid} − ₹{$spent} = ₹".($paid - $spent).'.', 'hard');
            },
        );

        $shapes = [
            ['Triangle', '3 sides and 3 corners', '2D shape'], ['Square', '4 equal sides and 4 right angles', '2D shape'],
            ['Rectangle', '4 sides with opposite sides equal and 4 right angles', '2D shape'], ['Circle', 'A round shape with 0 corners and 0 straight sides', '2D shape'],
            ['Pentagon', '5 straight sides and 5 vertices', '2D shape'], ['Hexagon', '6 straight sides and 6 vertices', '2D shape'],
            ['Cube', '6 identical square faces, 12 edges and 8 vertices', '3D solid'], ['Cuboid', '6 rectangular faces, 12 edges and 8 vertices', '3D solid'],
            ['Sphere', 'A round 3D solid with 1 curved surface and 0 edges', '3D solid'], ['Cylinder', '2 flat circular faces and 1 curved surface', '3D solid'],
            ['Cone', '1 flat circular base, 1 curved surface and 1 vertex', '3D solid'], ['Oval', 'A stretched circle with no straight sides or corners', '2D shape'],
        ];
        $g['Mathematics|2D & 3D Basic Shapes'] = G::mix(
            G::conceptBank('2D and 3D Geometry', $shapes),
            function () {
                $s = G::pick([['triangle', 3], ['square', 4], ['pentagon', 5], ['hexagon', 6], ['heptagon', 7], ['octagon', 8]]);
                $side = G::r(2, 15);

                return G::num("A regular {$s[0]} has {$s[1]} equal sides of length {$side} cm each. Find its perimeter:", $s[1] * $side, [($s[1] + 1) * $side, $s[1] + $side, max(1, $s[1] - 1) * $side], ' cm', "Perimeter = {$s[1]} × {$side} = ".($s[1] * $side).' cm.', 'easy');
            },
            function () {
                $a = G::r(2, 20);

                return G::num("A cube has edge length {$a} cm. What is the total length of all 12 edges?", 12 * $a, [6 * $a, 8 * $a, 4 * $a], ' cm', "A cube has 12 edges ⇒ 12 × {$a} = ".(12 * $a).' cm.', 'medium');
            },
        );

        $g['Mathematics|Repeating Patterns & Symmetry'] = G::mix(
            function () {
                $a = G::r(2, 15);
                $d = G::r(2, 8);

                return G::num("Find the next number in the pattern: {$a}, ".($a + $d).', '.($a + 2 * $d).', '.($a + 3 * $d).', ___', $a + 4 * $d, [$a + 4 * $d + 1, $a + 4 * $d + $d, $a + 3 * $d + 1], '', "Add {$d} each step: ".($a + 3 * $d)." + {$d} = ".($a + 4 * $d).'.', 'easy');
            },
            function () {
                $p = G::pick([['A, B, A, B, A, ___', 'B', ['A', 'C', 'AB']], ['▲, ●, ▲, ●, ▲, ___', '●', ['▲', '■', '★']], ['1, 2, 3, 1, 2, 3, 1, ___', '2', ['1', '3', '4']], ['Red, Blue, Green, Red, Blue, ___', 'Green', ['Red', 'Blue', 'Yellow']], ['X, X, Y, X, X, Y, X, X, ___', 'Y', ['X', 'Z', 'XY']], ['2, 4, 8, 16, ___', '32', ['24', '20', '18']]]);

                return G::q("Complete the pattern: {$p[0]}", $p[1], $p[2], "Follow the repeating rule to get {$p[1]}.", 'medium');
            },
            function () {
                $f = G::pick([['Square', 4], ['Rectangle (not a square)', 2], ['Equilateral triangle', 3], ['Regular hexagon', 6], ['Isosceles triangle', 1], ['Scalene triangle', 0]]);

                return G::num("How many lines of symmetry does a {$f[0]} have?", $f[1], [$f[1] + 1, max(0, $f[1] - 1), $f[1] + 2], '', "A {$f[0]} has {$f[1]} line(s) of symmetry.", 'hard');
            },
        );

        $g['Mathematics|Spatial Orientation & Positions'] = G::chain(
            G::conceptBank('Spatial Orientation', [
                ['Above', 'Located directly higher up than a reference object', 'Opposite of below', 'easy'],
                ['Below', 'Located directly lower down than a reference object', 'Opposite of above', 'easy'],
                ['Inside', 'Contained within the boundary of a shape or box', 'Opposite of outside', 'easy'],
                ['Outside', 'Positioned beyond the outer boundary of an object', 'Opposite of inside', 'easy'],
                ['Between', 'In the space separating two objects', 'Middle position', 'easy'],
                ['Clockwise', 'Turning in the same direction as clock hands move (12 → 3 → 6 → 9)', 'Rightward circular turn', 'medium'],
                ['Anti-clockwise', 'Turning in the opposite direction to clock hands (12 → 9 → 6 → 3)', 'Leftward circular turn', 'medium'],
                ['Quarter turn', 'A rotation of 90 degrees (one-fourth of a full circle)', 'Right-angle turn', 'medium'],
                ['Half turn', 'A rotation of 180 degrees facing the exact opposite direction', 'Straight-angle turn', 'medium'],
                ['North-East', 'The diagonal direction halfway between North and East', '45° clockwise from North', 'hard'],
                ['South-West', 'The diagonal direction halfway between South and West', 'Opposite of North-East', 'hard'],
                ['Front view', 'What a 3D object looks like when viewed straight from the front', 'Elevation view', 'hard'],
                ['Top view', 'What a 3D object looks like when viewed directly from above', 'Plan view', 'hard'],
                ['Side view', 'What a 3D object looks like when viewed from the left or right', 'Profile view', 'hard'],
                ['Mirror reflection', 'Flipping an object across a line so left and right swap', 'Lateral inversion', 'hard'],
                ['Diagonal', 'A straight slant line joining opposite corners', 'Corner-to-corner path', 'medium'],
                ['Adjacent', 'Located right next to something with a shared edge or side', 'Immediate neighbour', 'medium'],
                ['Parallel', 'Two lines that stay the same distance apart and never meet', 'Railway-track alignment', 'medium'],
            ]),
            function () {
                $dirs = ['North', 'East', 'South', 'West'];
                $i = G::r(0, 3);
                $turn = G::pick(['right', 'left']);
                $ans = $turn === 'right' ? $dirs[($i + 1) % 4] : $dirs[($i + 3) % 4];

                return G::q("You are facing {$dirs[$i]}. If you make a quarter turn to your {$turn}, which direction do you face?", $ans, array_values(array_diff($dirs, [$ans])), "Turning 90° {$turn} from {$dirs[$i]} points to {$ans}.", 'medium');
            }
        );

        /* ========================================================= MIDDLE SCHOOL (6-8) */
        $g['Mathematics|Algebraic Expressions & Identities'] = G::mix(
            function () {
                $a = G::r(2, 9);
                $b = G::r(2, 9);
                $x = G::r(2, 6);

                return G::num("Evaluate {$a}x + {$b} when x = {$x}:", $a * $x + $b, [$a * $x - $b, ($a + $b) * $x, $a + $b + $x], '', "{$a}({$x}) + {$b} = ".($a * $x)." + {$b} = ".($a * $x + $b).'.', 'easy');
            },
            function () {
                $a = G::r(2, 8);
                $b = G::r(2, 8);
                $c = G::r(1, 7);

                return G::q("Simplify: ({$a}x + {$b}) + ({$c}x − 2)", ($a + $c).'x + '.($b - 2), [($a + $c).'x + '.($b + 2), ($a - $c).'x + '.($b - 2), ($a + $c + $b - 2).'x'], "Combine like terms: ({$a}+{$c})x + ({$b}−2) = ".($a + $c).'x + '.($b - 2).'.', 'medium');
            },
            function () {
                $k = G::r(2, 9);

                return G::q("Expand (x + {$k})²:", 'x² + '.(2 * $k).'x + '.($k * $k), ["x² + {$k}x + ".($k * $k), 'x² + '.($k * $k), 'x² + '.(2 * $k)."x + {$k}"], '(a + b)² = a² + 2ab + b² = x² + '.(2 * $k).'x + '.($k * $k).'.', 'hard');
            },
        );

        $g['Mathematics|Factorisation of Polynomials'] = G::mix(
            function () {
                $a = G::r(2, 9);
                $b = G::r(1, 9);

                return G::q("Factorise {$a}x + ".($a * $b).':', "{$a}(x + {$b})", ["{$a}(x + ".($a * $b).')', "x({$a} + {$b})", "{$a}(x − {$b})"], "Take out the common factor {$a}: {$a}(x + {$b}).", 'easy');
            },
            function () {
                $k = G::r(2, 12);

                return G::q('Factorise x² − '.($k * $k).':', "(x − {$k})(x + {$k})", ["(x − {$k})²", "(x + {$k})²", '(x − '.($k * $k).')(x + 1)'], 'Difference of squares a² − b² = (a − b)(a + b).', 'medium');
            },
            function () {
                $p = G::r(1, 7);
                $q = G::r(1, 7);
                if ($p === $q) {
                    $q++;
                }

                return G::q('Factorise x² + '.($p + $q).'x + '.($p * $q).':', "(x + {$p})(x + {$q})", ["(x − {$p})(x − {$q})", '(x + '.($p + $q).')(x + 1)', "(x + {$p})(x − {$q})"], "Split middle term: {$p} + {$q} = ".($p + $q)." and {$p}×{$q} = ".($p * $q).'.', 'hard');
            },
        );

        $g['Mathematics|Linear Equations in One Variable'] = G::mix(
            function () {
                $a = G::r(2, 9);
                $x = G::r(2, 15);
                $b = G::r(1, 20);
                $rhs = $a * $x + $b;

                return G::num("Solve for x: {$a}x + {$b} = {$rhs}", $x, [$x + 1, $x - 1, intdiv($rhs + $b, $a)], '', "{$a}x = {$rhs} − {$b} = ".($a * $x)." ⇒ x = {$x}.", 'easy');
            },
            function () {
                $a = G::r(3, 9);
                $c = G::r(1, $a - 1);
                $x = G::r(2, 12);
                $b = G::r(1, 15);
                $d = ($a - $c) * $x + $b;

                return G::num("Solve for x: {$a}x + {$b} = {$c}x + {$d}", $x, [$x + 2, $x - 1, ($d + $b)], '', "({$a} − {$c})x = {$d} − {$b} ⇒ ".($a - $c).'x = '.(($a - $c) * $x)." ⇒ x = {$x}.", 'medium');
            },
            function () {
                $k = G::r(2, 6);
                $x = G::r(4, 15);
                $sum = $x + $k * $x;

                return G::num("One number is {$k} times another. Their sum is {$sum}. Find the smaller number:", $x, [$k * $x, $x + 2, intdiv($sum, $k)], '', "x + {$k}x = {$sum} ⇒ ".($k + 1)."x = {$sum} ⇒ x = {$x}.", 'hard');
            },
        );

        $g['Mathematics|Bar Graphs, Pie Charts & Probability'] = G::mix(
            function () {
                $part = G::pick([1, 2, 3, 4, 5]);
                $tot = G::pick([8, 10, 12, 20]);
                if ($part >= $tot) {
                    $part = 3;
                }
                $deg = ($part / $tot) * 360;

                return G::num("In a pie chart, {$part} out of {$tot} students prefer Cricket. What is its central angle?", $deg, [$deg / 2, 360 - $deg, ($part / $tot) * 100], '°', "({$part}/{$tot}) × 360° = {$deg}°.", 'medium');
            },
            function () {
                $r = G::r(2, 7);
                $b = G::r(2, 7);
                $tot = $r + $b;

                return G::q("A bag has {$r} red and {$b} blue balls. What is the probability of picking a red ball?", G::frac($r, $tot), [G::frac($b, $tot), G::frac($r, $b), G::frac(1, $tot)], "P(red) = {$r}/({$r}+{$b}) = ".G::frac($r, $tot).'.', 'easy');
            },
            function () {
                $a = G::r(10, 40);
                $b = G::r(10, 40);
                $c = G::r(10, 40);

                return G::num("A bar graph shows books read in 3 months: {$a}, {$b}, and {$c}. How many books were read in total?", $a + $b + $c, [$a + $b, $a + $b + $c + 10, (int) round(($a + $b + $c) / 3)], '', "Total = {$a} + {$b} + {$c} = ".($a + $b + $c).'.', 'easy');
            },
        );

        $g['Mathematics|Ratio, Proportion & Percentages'] = G::mix(
            function () {
                $p = G::pick([10, 15, 20, 25, 30, 40, 50, 75]);
                $n = G::r(2, 20) * 20;

                return G::num("Find {$p}% of {$n}:", ($p * $n) / 100, [($p * $n) / 10, $n - $p, ($p * $n) / 100 + 10], '', "({$p}/100) × {$n} = ".(($p * $n) / 100).'.', 'easy');
            },
            function () {
                $a = G::r(2, 7);
                $b = G::r(2, 7);
                $part = G::r(2, 12);
                $tot = ($a + $b) * $part;

                return G::num("₹{$tot} is divided in the ratio {$a} : {$b}. Find the first share:", $a * $part, [$b * $part, $part, $a * ($part + 1)], '', "One part = {$tot}/".($a + $b)." = {$part}. First share = {$a} × {$part} = ".($a * $part).'.', 'medium');
            },
            function () {
                $cp = G::r(4, 20) * 50;
                $pct = G::pick([10, 20, 25]);
                $sp = $cp * (100 + $pct) / 100;

                return G::num("An item bought for ₹{$cp} is sold at a {$pct}% profit. Find the selling price:", $sp, [$cp + $pct, $cp * (100 - $pct) / 100, $sp + 50], '', "SP = {$cp} × (1 + {$pct}/100) = ₹{$sp}.", 'hard');
            },
        );

        $g['Mathematics|Simple Interest & Compound Interest'] = G::mix(
            function () {
                $p = G::r(2, 20) * 500;
                $r = G::r(4, 12);
                $t = G::r(2, 5);
                $si = ($p * $r * $t) / 100;

                return G::num("Find the Simple Interest on ₹{$p} at {$r}% p.a. for {$t} years:", $si, [$si / 2, $p + $si, $si * 2], '', "SI = (P×R×T)/100 = ({$p}×{$r}×{$t})/100 = ₹{$si}.", 'easy');
            },
            function () {
                $p = G::pick([1000, 2000, 4000, 5000, 10000]);
                $r = G::pick([10, 20]);
                $amt = $p * ((1 + $r / 100) ** 2);

                return G::num("Find the Compound Amount on ₹{$p} at {$r}% p.a. compounded annually for 2 years:", $amt, [$p + ($p * $r * 2) / 100, $amt + 100, $amt - $p], '', "A = P(1 + R/100)² = {$p} × ".((1 + $r / 100) ** 2)." = ₹{$amt}.", 'medium');
            },
            function () {
                $p = G::pick([1000, 2500, 5000, 10000]);
                $r = G::pick([10, 20]);
                $diff = $p * (($r / 100) ** 2);

                return G::num("Find the difference between CI and SI on ₹{$p} at {$r}% p.a. for 2 years:", $diff, [$diff * 2, ($p * $r * 2) / 100, $diff + 50], '', "For 2 years, CI − SI = P(R/100)² = ₹{$diff}.", 'hard');
            },
        );

        $g['Mathematics|Lines, Angles & Transversals'] = G::mix(
            function () {
                $a = G::r(15, 75);

                return G::num("Find the complement of {$a}°:", 90 - $a, [180 - $a, $a, 90 + $a], '°', "Complementary angles add to 90°: 90 − {$a} = ".(90 - $a).'°.', 'easy');
            },
            function () {
                $a = G::r(25, 155);

                return G::num("Find the supplement of {$a}°:", 180 - $a, [90 - $a > 0 ? 90 - $a : 90, 360 - $a, $a], '°', "Supplementary angles add to 180°: 180 − {$a} = ".(180 - $a).'°.', 'easy');
            },
            function () {
                $a = G::r(35, 145);

                return G::num("Two parallel lines are cut by a transversal. If one interior angle is {$a}°, find its co-interior (same-side interior) angle:", 180 - $a, [$a, 90, 360 - $a], '°', "Co-interior angles between parallel lines are supplementary: 180 − {$a} = ".(180 - $a).'°.', 'medium');
            },
        );

        $g['Mathematics|Perimeter, Area & Surface Area of Prisms'] = G::mix(
            function () {
                $l = G::r(4, 25);
                $b = G::r(3, 20);

                return G::num("Find the perimeter of a rectangle with length {$l} cm and breadth {$b} cm:", 2 * ($l + $b), [$l * $b, $l + $b, 4 * $l], ' cm', "Perimeter = 2(l + b) = 2({$l} + {$b}) = ".(2 * ($l + $b)).' cm.', 'easy');
            },
            function () {
                $l = G::r(3, 12);
                $b = G::r(3, 10);
                $h = G::r(2, 10);
                $tsa = 2 * ($l * $b + $b * $h + $h * $l);

                return G::num("Find the total surface area of a cuboid of dimensions {$l} cm × {$b} cm × {$h} cm:", $tsa, [$l * $b * $h, 2 * ($l + $b) * $h, $l * $b + $b * $h + $h * $l], ' cm²', "TSA = 2(lb + bh + hl) = {$tsa} cm².", 'medium');
            },
            function () {
                $a = G::r(3, 14);

                return G::num("Find the volume of a cube with edge {$a} cm:", $a ** 3, [6 * $a * $a, 4 * $a * $a, $a * $a], ' cm³', "Volume = a³ = {$a}³ = ".($a ** 3).' cm³.', 'hard');
            },
        );

        $g['Mathematics|Triangles & Quadrilateral Properties'] = G::mix(
            function () {
                $a = G::r(30, 80);
                $b = G::r(30, 80);
                $c = 180 - $a - $b;

                return G::num("Two angles of a triangle are {$a}° and {$b}°. Find the third angle:", $c, [180 - $a, 360 - $a - $b, 90 - $c > 0 ? 90 - $c : $c + 10], '°', "Angle sum of a triangle = 180° ⇒ 180 − ({$a} + {$b}) = {$c}°.", 'easy');
            },
            function () {
                $a = G::r(45, 135);

                return G::num("One angle of a parallelogram is {$a}°. Find its adjacent angle:", 180 - $a, [$a, 360 - $a, 90], '°', "Adjacent angles of a parallelogram add to 180°: 180 − {$a} = ".(180 - $a).'°.', 'medium');
            },
            function () {
                $n = G::r(5, 10);
                $sum = ($n - 2) * 180;

                return G::num("Find the sum of all interior angles of a {$n}-sided polygon:", $sum, [$n * 180, ($n - 1) * 180, 360], '°', "Sum = (n − 2) × 180° = ({$n} − 2) × 180° = {$sum}°.", 'hard');
            },
        );

        $g['Mathematics|Exponents, Powers & Scientific Notation'] = G::mix(
            function () {
                $b = G::r(2, 6);
                $m = G::r(2, 6);
                $n = G::r(2, 6);

                return G::q("Simplify {$b}".G::sup($m)." × {$b}".G::sup($n).':', "{$b}".G::sup($m + $n), ["{$b}".G::sup($m * $n), ($b * $b).G::sup($m + $n), "{$b}".G::sup(abs($m - $n))], "aᵐ × aⁿ = aᵐ⁺ⁿ = {$b}".G::sup($m + $n).'.', 'easy');
            },
            function () {
                $b = G::r(2, 99);

                return G::num("What is the value of ({$b})⁰ + 5⁰?", 2, [0, $b + 5, 1], '', 'Any non-zero number to power 0 is 1: 1 + 1 = 2.', 'medium');
            },
            function () {
                $m = G::r(2, 9);
                $k = G::r(3, 8);
                $val = $m / 10;

                return G::q('Write '.number_format($m * (10 ** ($k - 1))).' in standard scientific notation:', ($m / 1).' × 10'.G::sup($k - 1), [$m.' × 10'.G::sup($k), $val.' × 10'.G::sup($k - 2), $m.' × 10'.G::sup($k + 1)], "Move decimal {$k}−1 places left: {$m} × 10".G::sup($k - 1).'.', 'hard');
            },
        );

        $g['Mathematics|Fractions, Decimals & Rational Numbers'] = G::mix(
            function () {
                $d = G::pick([4, 5, 6, 8, 10]);
                $a = G::r(1, $d - 2);
                $b = G::r(1, $d - 1);

                return G::q("Add the fractions: {$a}/{$d} + {$b}/{$d}", G::frac($a + $b, $d), [G::frac($a + $b, 2 * $d), G::frac(abs($a - $b) ?: 1, $d), G::frac($a * $b, $d)], "Same denominator: ({$a}+{$b})/{$d} = ".G::frac($a + $b, $d).'.', 'easy');
            },
            function () {
                $a = G::r(1, 5);
                $b = G::r(2, 7);

                return G::q("What is the multiplicative inverse (reciprocal) of −{$a}/{$b}?", "−{$b}/{$a}", ["{$b}/{$a}", "{$a}/{$b}", "−{$a}/{$b}"], "The reciprocal keeps the sign and swaps numerator and denominator: −{$b}/{$a}.", 'medium');
            },
            function () {
                $a = G::r(12, 95) / 10;
                $b = G::r(2, 9);

                return G::num('Multiply: '.G::f($a)." × {$b} =", round($a * $b, 2), [round($a * $b * 10, 2), round($a + $b, 2), round($a * $b / 10, 2)], '', G::f($a)." × {$b} = ".G::f($a * $b).'.', 'hard');
            },
        );

        $g['Mathematics|Integers & Absolute Values'] = G::mix(
            function () {
                $a = -G::r(5, 45);
                $b = G::r(5, 45);

                return G::num("Calculate: ({$a}) + {$b} =", $a + $b, [$a - $b, abs($a) + $b, -$a - $b], '', "({$a}) + {$b} = ".($a + $b).'.', 'easy');
            },
            function () {
                $a = -G::r(3, 25);
                $b = -G::r(2, 15);

                return G::num("Find the product: ({$a}) × ({$b}) =", $a * $b, [-($a * $b), $a + $b, abs($a) + abs($b)], '', 'Negative × Negative = Positive: '.($a * $b).'.', 'medium');
            },
            function () {
                $a = -G::r(4, 30);
                $b = G::r(3, 20);

                return G::num("Evaluate |{$a}| − |−{$b}| =", abs($a) - $b, [-(abs($a) - $b), abs($a) + $b, $a - $b], '', "|{$a}| = ".abs($a)." and |−{$b}| = {$b}, so ".abs($a)." − {$b} = ".(abs($a) - $b).'.', 'hard');
            },
        );

        /* ========================================================= CLASS 9 & 10 */
        $g['Mathematics|Circle Theorems & Subtended Angles'] = G::mix(
            function () {
                $a = G::r(20, 80);

                return G::num("An arc subtends {$a}° at a point on the remaining part of the circle. What angle does it subtend at the centre?", 2 * $a, [$a, $a / 2, 180 - $a], '°', "Angle at centre = 2 × angle at circumference = 2 × {$a}° = ".(2 * $a).'°.', 'easy');
            },
            function () {
                $a = G::r(55, 135);

                return G::num("In a cyclic quadrilateral ABCD, ∠A = {$a}°. Find ∠C:", 180 - $a, [$a, 360 - $a, 90], '°', "Opposite angles of a cyclic quadrilateral sum to 180°: 180 − {$a} = ".(180 - $a).'°.', 'medium');
            },
            function () {
                $r = G::pick([5, 10, 13, 15, 17]);
                $d = $r === 5 ? 3 : ($r === 10 ? 6 : ($r === 13 ? 5 : ($r === 15 ? 9 : 8)));
                $half = (int) round(sqrt($r * $r - $d * $d));

                return G::num("A chord of a circle of radius {$r} cm is at distance {$d} cm from the centre. Find the length of the chord:", 2 * $half, [$half, $r + $d, $r - $d], ' cm', "Half-chord = √({$r}² − {$d}²) = {$half} cm ⇒ length = ".(2 * $half).' cm.', 'hard');
            },
        );

        $g['Mathematics|Herons Formula for Triangle Area'] = G::mix(
            function () {
                $k = G::r(1, 20);
                [$a, $b, $c] = [3 * $k, 4 * $k, 5 * $k];
                $s = ($a + $b + $c) / 2;
                $area = 6 * $k * $k;

                return G::num("Using Heron's formula, find the area of a triangle with sides {$a} cm, {$b} cm and {$c} cm:", $area, [$s, $a + $b + $c, 2 * $area], ' cm²', "s = {$s}, Area = √(s(s−a)(s−b)(s−c)) = {$area} cm².", 'medium');
            },
            function () {
                $k = G::r(1, 20);
                [$a, $b, $c] = [5 * $k, 12 * $k, 13 * $k];
                $s = ($a + $b + $c) / 2;

                return G::num("Find the semi-perimeter s of a triangle with sides {$a} cm, {$b} cm and {$c} cm:", $s, [2 * $s, $a + $b, $s + 5], ' cm', "s = ({$a} + {$b} + {$c})/2 = {$s} cm.", 'easy');
            },
            function () {
                $s = G::r(2, 30) * 2;

                return G::num("What is the area of an equilateral triangle of side {$s} cm? (in form k√3, give k)", ($s * $s) / 4, [$s * $s, $s / 2, $s], '√3 cm²', 'Area = (√3/4)a² = ('.($s * $s).'/4)√3 = '.G::f(($s * $s) / 4).'√3 cm².', 'hard');
            },
        );

        $g['Mathematics|Surface Areas & Volumes of Cones, Spheres & Cylinders'] = G::mix(
            function () {
                $r = G::pick([3, 7, 14]);
                $h = G::r(3, 15);
                $vol = intdiv(22 * $r * $r * $h, 7);

                return G::num("Find the volume of a cylinder with radius {$r} cm and height {$h} cm (use π = 22/7):", $vol, [$vol * 2, intdiv($vol, 3), $vol + 22], ' cm³', "V = πr²h = (22/7)×{$r}²×{$h} = {$vol} cm³.", 'easy');
            },
            function () {
                $r = G::pick([7, 14, 21]);
                $l = G::r(5, 20);
                $csa = intdiv(22 * $r * $l, 7);

                return G::num("Find the curved surface area of a cone of radius {$r} cm and slant height {$l} cm (π = 22/7):", $csa, [2 * $csa, intdiv($csa, 2), $csa + 44], ' cm²', "CSA = πrl = (22/7)×{$r}×{$l} = {$csa} cm².", 'medium');
            },
            function () {
                $r = G::pick([7, 14]);
                $sa = 4 * intdiv(22 * $r * $r, 7);

                return G::num("Find the surface area of a sphere of radius {$r} cm (π = 22/7):", $sa, [intdiv($sa, 4), intdiv($sa, 2), $sa + 88], ' cm²', "SA = 4πr² = {$sa} cm².", 'hard');
            },
        );

        $g['Mathematics|Cartesian Plane & Coordinates'] = G::mix(
            function () {
                $x = G::pick([-5, -3, -2, 2, 4, 6]);
                $y = G::pick([-4, -2, -1, 3, 5, 7]);
                $q = $x > 0 ? ($y > 0 ? 'Quadrant I' : 'Quadrant IV') : ($y > 0 ? 'Quadrant II' : 'Quadrant III');

                return G::q("In which quadrant does the point ({$x}, {$y}) lie?", $q, array_values(array_diff(['Quadrant I', 'Quadrant II', 'Quadrant III', 'Quadrant IV'], [$q])), "Signs ({$x}, {$y}) place it in {$q}.", 'easy');
            },
            function () {
                $x = G::r(-9, 9);
                $y = G::r(-9, 9);

                return G::num("What is the abscissa (x-coordinate) of the point ({$x}, {$y})?", $x, [$y, -$x ?: 1, $x + $y], '', "In (x, y), the first number {$x} is the abscissa.", 'easy');
            },
            function () {
                $a = G::r(2, 9);
                $b = G::r(2, 9);

                return G::num("What is the perpendicular distance of the point ({$a}, {$b}) from the x-axis?", $b, [$a, $a + $b, abs($a - $b)], ' units', "Distance from x-axis = |y-coordinate| = {$b}.", 'medium');
            },
        );

        $g['Mathematics|Congruence Criteria of Triangles (SAS, ASA, SSS, RHS)'] = G::conceptBank('Triangle Congruence', [
            ['SSS Criterion', 'All three pairs of corresponding sides are equal', 'Side-Side-Side congruence', 'easy'],
            ['SAS Criterion', 'Two sides and the included angle between them are equal', 'Side-Angle-Side congruence', 'easy'],
            ['ASA Criterion', 'Two angles and the included side between them are equal', 'Angle-Side-Angle congruence', 'easy'],
            ['AAS Criterion', 'Two pairs of angles and a non-included pair of sides are equal', 'Follows from ASA + angle sum', 'medium'],
            ['RHS Criterion', 'Right angle, hypotenuse and one corresponding side are equal in right triangles', 'Right-Hypotenuse-Side', 'easy'],
            ['CPCT', 'Corresponding Parts of Congruent Triangles are equal', 'Used after proving congruence', 'easy'],
            ['SSA / AAA', 'Not valid general criteria for triangle congruence', 'AAA proves similarity, not congruence', 'hard'],
            ['Isosceles Triangle Theorem', 'Angles opposite to equal sides of a triangle are equal', 'Base angles equal', 'medium'],
            ['Converse of Isosceles Theorem', 'Sides opposite to equal angles of a triangle are equal', 'Two equal sides', 'medium'],
            ['Triangle Inequality', 'Sum of any two sides of a triangle is strictly greater than the third side', 'a + b > c', 'medium'],
            ['Greater Side Theorem', 'The angle opposite the longer side of a triangle is larger', 'Side-angle ordering', 'hard'],
            ['Congruent Circles', 'Two circles with equal radii are always congruent', 'Equal radii', 'easy'],
            ['Equilateral Triangle Angles', 'Each interior angle of an equilateral triangle measures 60°', 'All 3 sides equal', 'easy'],
            ['Perpendicular from Vertex', 'In an isosceles triangle, the altitude to the base bisects both base and vertex angle', 'Line of symmetry', 'hard'],
            ['Diagonal of a Parallelogram', 'Divides the parallelogram into two congruent triangles', 'Proven by ASA/SSS', 'medium'],
            ['Exterior Angle Inequality', 'An exterior angle is greater than either interior opposite angle', 'Strict inequality', 'hard'],
            ['Hypotenuse Property', 'In a right-angled triangle, the hypotenuse is the longest side', 'Opposite 90° angle', 'easy'],
            ['Congruence Symbol', 'Denoted by ≅ (equal in both shape and size)', 'Same area and perimeter', 'easy'],
        ]);

        $g['Mathematics|Properties of Parallelograms & Quadrilaterals'] = G::mix(
            G::conceptBank('Quadrilaterals', [
                ['Parallelogram', 'Opposite sides are parallel and equal; diagonals bisect each other', 'Opposite angles equal', 'easy'],
                ['Rectangle', 'A parallelogram with every interior angle equal to 90° and equal diagonals', 'Diagonals equal & bisect', 'easy'],
                ['Rhombus', 'A parallelogram with all four sides equal and diagonals bisecting at 90°', 'Perpendicular diagonals', 'easy'],
                ['Square', 'A quadrilateral with all sides equal, all angles 90° and equal perpendicular diagonals', 'Both rectangle & rhombus', 'easy'],
                ['Trapezium', 'A quadrilateral with exactly one pair of parallel opposite sides', 'Area = ½(a+b)h', 'medium'],
                ['Kite', 'Two pairs of equal adjacent sides with perpendicular diagonals', 'One diagonal bisects the other', 'medium'],
                ['Mid-Point Theorem', 'Line joining midpoints of two sides of a triangle is parallel to and half the third side', 'DE = ½BC and DE ∥ BC', 'hard'],
                ['Angle Bisectors of Parallelogram', 'Form a rectangle inside the parallelogram', 'Adjacent angles sum to 180°', 'hard'],
                ['Quadrilateral Angle Sum', 'All four interior angles add up to 360°', 'Sum = 360°', 'easy'],
                ['Midpoint Quadrilateral', 'Joining midpoints of any quadrilateral always forms a parallelogram', 'Varignon theorem', 'hard'],
                ['Rhombus Area', 'Half the product of its two diagonals (½ × d₁ × d₂)', 'Diagonals at 90°', 'medium'],
                ['Square Diagonals', 'Equal in length, bisect each other at 90°, and bisect vertex angles into 45°', 'd = a√2', 'medium'],
            ]),
            function () {
                $d1 = G::r(4, 16) * 2;
                $d2 = G::r(3, 14) * 2;

                return G::num("Find the area of a rhombus whose diagonals are {$d1} cm and {$d2} cm:", ($d1 * $d2) / 2, [$d1 * $d2, $d1 + $d2, ($d1 * $d2) / 4], ' cm²', "Area = ½ × {$d1} × {$d2} = ".(($d1 * $d2) / 2).' cm².', 'medium');
            }
        );

        $g['Mathematics|Equations of Lines Parallel to Axes'] = G::mix(
            function () {
                $k = G::r(-25, 25) ?: 4;

                return G::q("The equation y = {$k} represents a line parallel to which axis?", 'x-axis', ['y-axis', 'Origin only', 'Line y = x'], "Since y is constant at {$k}, the line is horizontal and parallel to the x-axis.", 'easy');
            },
            function () {
                $k = G::r(-25, 25) ?: -3;

                return G::q("The equation x = {$k} represents a line parallel to which axis?", 'y-axis', ['x-axis', 'Line y = −x', 'Neither axis'], "Since x is constant at {$k}, the line is vertical and parallel to the y-axis.", 'easy');
            },
            function () {
                $d = G::r(2, 30);

                return G::q("Write the equation of a line parallel to the x-axis at distance {$d} units above it:", "y = {$d}", ["x = {$d}", "y = −{$d}", "x + y = {$d}"], "Points {$d} units above the x-axis all have y = {$d}.", 'medium');
            },
        );

        $g['Mathematics|Linear Equations Graphing & Solutions'] = G::mix(
            function () {
                $a = G::r(2, 6);
                $b = G::r(1, 5);
                $x = G::r(1, 6);
                $y = G::r(1, 6);
                $c = $a * $x + $b * $y;

                return G::q("Which point is a solution of {$a}x + {$b}y = {$c}?", "({$x}, {$y})", ['('.($x + 1).", {$y})", "({$x}, ".($y + 1).')', '('.($x + 2).', '.($y + 1).')'], "Substitute ({$x}, {$y}): {$a}({$x}) + {$b}({$y}) = {$c}.", 'easy');
            },
            function () {
                $m = G::r(2, 7);
                $c = G::r(-5, 9);

                return G::num("Where does the line y = {$m}x ".($c >= 0 ? "+ {$c}" : '− '.abs($c)).' cross the y-axis? (Give the y-coordinate)', $c, [$m, -$c ?: 1, $c + $m], '', "Set x = 0 ⇒ y = {$c}.", 'medium');
            },
            function () {
                $a = G::r(2, 6);
                $b = G::r(2, 6);
                $c = $a * $b;

                return G::num("Find the x-intercept of the line {$a}x + {$b}y = {$c}:", $b, [$a, $c, -$b], '', "Set y = 0 ⇒ {$a}x = {$c} ⇒ x = {$b}.", 'hard');
            },
        );

        $g['Mathematics|Algebraic Identities Expansion'] = G::mix(
            function () {
                $a = G::r(2, 8);

                return G::q("Expand (x − {$a})²:", 'x² − '.(2 * $a).'x + '.($a * $a), ['x² + '.(2 * $a).'x + '.($a * $a), 'x² − '.($a * $a), "x² − {$a}x + ".($a * $a)], '(a − b)² = a² − 2ab + b².', 'easy');
            },
            function () {
                $a = G::r(12, 48);
                $b = $a - 2;

                return G::num("Use a² − b² to evaluate {$a}² − {$b}²:", ($a + $b) * ($a - $b), [($a - $b) ** 2, $a + $b, $a * $b], '', "({$a} + {$b})({$a} − {$b}) = ".($a + $b).' × 2 = '.(($a + $b) * 2).'.', 'medium');
            },
            function () {
                $a = G::r(1, 5);
                $b = G::r(1, 5);

                return G::q("Using (x + a)(x + b), expand (x + {$a})(x + {$b}):", 'x² + '.($a + $b).'x + '.($a * $b), ['x² + '.($a * $b).'x + '.($a + $b), 'x² + '.($a + $b).'x + '.($a + $b), 'x² − '.($a + $b).'x + '.($a * $b)], 'Sum = '.($a + $b).', product = '.($a * $b).'.', 'hard');
            },
        );

        $g['Mathematics|Irrational Numbers & Real Number Line'] = G::mix(
            function () {
                $p = G::pick([2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 31]);

                return G::q('Which of the following is an irrational number?', "√{$p}", ['√'.($p * $p), G::frac($p, 2), '0.'.$p], "Since {$p} is not a perfect square, √{$p} is non-terminating non-repeating (irrational).", 'easy');
            },
            function () {
                $a = G::r(2, 15);
                $b = G::pick([2, 3, 5, 6, 7, 10, 11]);

                return G::num("Simplify ({$a} + √{$b})({$a} − √{$b}):", $a * $a - $b, [$a * $a + $b, $a - $b, 2 * $a], '', '(a + √b)(a − √b) = a² − b = '.($a * $a)." − {$b} = ".($a * $a - $b).'.', 'medium');
            },
            function () {
                $p = G::pick([2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19]);

                return G::q("Rationalise the denominator of 1/(√{$p} − 1):", "(√{$p} + 1)/".($p - 1), ["(√{$p} − 1)/".($p - 1), "(√{$p} + 1)/".($p + 1), "√{$p} + 1"], "Multiply top and bottom by (√{$p} + 1): (√{$p} + 1)/({$p} − 1).", 'hard');
            },
        );

        $g['Mathematics|Remainder & Factor Theorems'] = G::mix(
            function () {
                $a = G::r(1, 5);
                $k = G::r(1, 6);
                $c = G::r(1, 9);
                $rem = $a * $a + $k * $a + $c;

                return G::num("Find the remainder when p(x) = x² + {$k}x + {$c} is divided by (x − {$a}):", $rem, [$a * $a - $k * $a + $c, $c, $rem + $a], '', "By Remainder Theorem, remainder = p({$a}) = {$a}² + {$k}({$a}) + {$c} = {$rem}.", 'easy');
            },
            function () {
                $r1 = G::r(1, 5);
                $r2 = G::r(2, 6);
                if ($r1 === $r2) {
                    $r2++;
                }

                return G::q("If (x − {$r1}) is a factor of x² − ".($r1 + $r2).'x + k, find k:', (string) ($r1 * $r2), [(string) ($r1 + $r2), (string) (-$r1 * $r2), (string) ($r1 * $r1)], "Set p({$r1}) = 0: {$r1}² − ".($r1 + $r2)."({$r1}) + k = 0 ⇒ k = ".($r1 * $r2).'.', 'medium');
            },
            function () {
                $a = G::r(2, 6);

                return G::num("What is the remainder when x³ − {$a}³ is divided by (x − {$a})?", 0, [$a ** 3, 2 * ($a ** 3), $a], '', "p({$a}) = {$a}³ − {$a}³ = 0, so (x − {$a}) is a factor.", 'hard');
            },
        );

        $g['Mathematics|Empirical Probability Basics'] = G::mix(
            function () {
                $n = G::pick([50, 100, 200, 500]);
                $h = G::r(15, $n - 10);

                return G::q("A coin is tossed {$n} times and heads appears {$h} times. Find the empirical probability of getting a head:", G::frac($h, $n), [G::frac($n - $h, $n), G::frac(1, 2), G::frac($h, $n + 10)], "Empirical P(E) = {$h}/{$n} = ".G::frac($h, $n).'.', 'easy');
            },
            function () {
                $n = G::pick([40, 60, 80, 120]);
                $f = G::r(5, $n - 5);

                return G::q("A die is rolled {$n} times and '6' comes up {$f} times. Find the empirical probability of NOT getting '6':", G::frac($n - $f, $n), [G::frac($f, $n), G::frac(5, 6), G::frac(1, 6)], "Not-6 count = {$n} − {$f} = ".($n - $f).' ⇒ P = '.G::frac($n - $f, $n).'.', 'medium');
            },
            function () {
                $p = G::r(15, 85) / 100;

                return G::num('If the probability of winning a game is '.G::f($p).', what is the probability of not winning?', round(1 - $p, 2), [$p, 1.0, round(0.5 - $p, 2) > 0 ? round(0.5 - $p, 2) : 0.1], '', 'P(not E) = 1 − P(E) = 1 − '.G::f($p).' = '.G::f(1 - $p).'.', 'easy');
            },
        );

        $g['Mathematics|Mean, Median & Mode of Ungrouped Data'] = G::mix(
            function () {
                $vals = [G::r(4, 20), G::r(4, 20), G::r(4, 20), G::r(4, 20), G::r(4, 20)];
                $sum = array_sum($vals);
                $vals[4] += (5 - ($sum % 5)) % 5;
                $mean = array_sum($vals) / 5;

                return G::num('Find the mean of the data: '.implode(', ', $vals), $mean, [$mean + 1, $mean - 1, G::medianOf($vals)], '', 'Mean = ('.array_sum($vals).") / 5 = {$mean}.", 'easy');
            },
            function () {
                $vals = [];
                while (count($vals) < 5) {
                    $vals[G::r(2, 35)] = true;
                }
                $arr = array_keys($vals);
                $med = G::medianOf($arr);

                return G::num('Find the median of: '.implode(', ', $arr), $med, [$arr[0], $arr[4], round(array_sum($arr) / 5, 1)], '', "Arrange in ascending order and take the middle (3rd) value: {$med}.", 'medium');
            },
            function () {
                $m = G::r(5, 19);
                $a = $m + 3;
                $b = $m - 2;
                $c = $m + 5;
                $list = [$a, $m, $b, $m, $c, $m, $a];

                return G::num('Find the mode of the observations: '.implode(', ', $list), $m, [$a, $b, $c], '', "{$m} occurs 3 times (most frequently), so mode = {$m}.", 'easy');
            },
        );

        $g['Mathematics|Similarity Criteria & Basic Proportionality Theorem'] = G::mix(
            function () {
                $ad = G::r(2, 9);
                $db = G::r(2, 9);
                $ae = G::r(2, 9);
                $ec = ($ae * $db) / $ad;

                return G::num("In ΔABC, DE ∥ BC with D on AB and E on AC. If AD = {$ad} cm, DB = {$db} cm, and AE = {$ae} cm, find EC:", round($ec, 2), [round(($ad * $ae) / $db, 2), $db, $ad + $ae], ' cm', "By BPT, AD/DB = AE/EC ⇒ {$ad}/{$db} = {$ae}/EC ⇒ EC = ".G::f($ec).' cm.', 'medium');
            },
            function () {
                $r1 = G::r(2, 7);
                $r2 = $r1 + G::r(1, 5);

                return G::q("Two similar triangles have sides in ratio {$r1} : {$r2}. What is the ratio of their areas?", ($r1 * $r1).' : '.($r2 * $r2), ["{$r1} : {$r2}", ($r1 ** 3).' : '.($r2 ** 3), (2 * $r1).' : '.(2 * $r2)], "Area ratio = (side ratio)² = {$r1}² : {$r2}².", 'hard');
            },
            G::conceptBank('Triangle Similarity', [
                ['AA / AAA Similarity', 'If two pairs of corresponding angles are equal, the triangles are similar', 'Equiangular triangles are similar', 'easy'],
                ['SAS Similarity', 'One angle equal and the two sides including it are proportional', 'Proportional sides + included angle', 'easy'],
                ['SSS Similarity', 'All three pairs of corresponding sides are in the same ratio', 'Side-Side-Side proportionality', 'easy'],
                ['Basic Proportionality Theorem', 'A line parallel to one side of a triangle divides the other two sides in the same ratio', 'Thales Theorem', 'medium'],
            ])
        );

        $g['Mathematics|Surface Areas & Volumes of Combinations of Solids'] = G::mix(
            function () {
                $a = G::r(2, 25);

                return G::num("Two cubes each of edge {$a} cm are joined end-to-end to form a cuboid. Find its total surface area:", 10 * $a * $a, [12 * $a * $a, 8 * $a * $a, 6 * $a * $a], ' cm²', "New cuboid has dimensions {$a} × {$a} × ".(2 * $a).': TSA = 10a² = '.(10 * $a * $a).' cm².', 'medium');
            },
            function () {
                $r = G::pick([7, 14, 21, 28]);
                $h = G::r(5, 35);
                $vol = intdiv(22 * $r * $r * $h, 7) + intdiv(22 * ($r ** 3), 21);

                return G::num("A cylindrical vessel of radius {$r} cm and height {$h} cm is topped by a cone of height {$r} cm and same radius. Find total volume (π = 22/7):", round($vol, 1), [round($vol + 220, 1), intdiv(22 * $r * $r * $h, 7), $r * $r * $h], ' cm³', "V = πr²h + ⅓πr²({$r}).", 'hard');
            },
            function () {
                $r = G::r(2, 30);
                $l = G::r(5, 35);

                return G::num("A toy is a cone of radius {$r} cm and slant height {$l} cm on a hemisphere of radius {$r} cm. Find total surface area in terms of π:", $r * ($l + 2 * $r), [$r * ($l + $r), 2 * $r * ($l + $r), $r * $r * ($l + 2 * $r)], 'π cm²', 'TSA = πr(l + 2r) = '.($r * ($l + 2 * $r)).'π cm².', 'easy');
            },
        );

        $g['Mathematics|Tangents to a Circle from an External Point'] = G::mix(
            function () {
                [$r, $d, $t] = G::pick([[3, 5, 4], [5, 13, 12], [6, 10, 8], [8, 17, 15], [9, 15, 12], [12, 20, 16], [7, 25, 24]]);

                return G::num("From a point Q at distance {$d} cm from centre O of a circle of radius {$r} cm, find the length of tangent PQ:", $t, [$d - $r, $d + $r, $r], ' cm', "By Pythagoras (OP ⊥ PQ): PQ = √({$d}² − {$r}²) = {$t} cm.", 'medium');
            },
            function () {
                $a = G::r(30, 130);

                return G::num("Tangents PA and PB from P to circle with centre O make ∠APB = {$a}°. Find ∠AOB:", 180 - $a, [$a, 90, 360 - $a], '°', "∠APB + ∠AOB = 180° ⇒ ∠AOB = 180 − {$a} = ".(180 - $a).'°.', 'easy');
            },
            function () {
                $ab = G::r(5, 14);
                $bc = G::r(4, 12);
                $cd = G::r(5, 13);
                $da = $ab + $cd - $bc;
                if ($da <= 0) {
                    return null;
                }

                return G::num("A quadrilateral ABCD circumscribes a circle. If AB = {$ab} cm, BC = {$bc} cm, and CD = {$cd} cm, find DA:", $da, [$ab + $bc - $cd, $cd + $bc - $ab, $ab], ' cm', "Opposite sides of a circumscribed quad sum equally: AB + CD = BC + DA ⇒ DA = {$da} cm.", 'hard');
            },
        );

        $g['Mathematics|Arithmetic Progressions (nth Term & Sum)'] = G::mix(
            function () {
                $a = G::r(2, 15);
                $d = G::r(2, 9);
                $n = G::r(6, 25);
                $an = $a + ($n - 1) * $d;

                return G::num("Find the {$n}th term of the AP: {$a}, ".($a + $d).', '.($a + 2 * $d).', …', $an, [$a + $n * $d, $an - $d, $a * $n], '', "aₙ = a + (n−1)d = {$a} + ".($n - 1)."×{$d} = {$an}.", 'easy');
            },
            function () {
                $a = G::r(1, 10);
                $d = G::r(2, 6);
                $n = G::r(5, 15);
                $sn = intdiv($n * (2 * $a + ($n - 1) * $d), 2);

                return G::num("Find the sum of the first {$n} terms of the AP: {$a}, ".($a + $d).', '.($a + 2 * $d).', …', $sn, [$sn + $n, $n * ($a + ($n - 1) * $d), $sn - $a], '', "Sₙ = (n/2)[2a + (n−1)d] = {$sn}.", 'medium');
            },
            function () {
                $n = G::r(10, 40);

                return G::num("Find the sum of the first {$n} positive integers:", intdiv($n * ($n + 1), 2), [$n * $n, intdiv($n * ($n - 1), 2), $n * ($n + 1)], '', 'Sum = n(n+1)/2 = '.intdiv($n * ($n + 1), 2).'.', 'easy');
            },
        );

        $g['Mathematics|Pair of Linear Equations (Substitution & Elimination)'] = G::mix(
            function () {
                $x = G::r(2, 14);
                $y = G::r(1, 12);
                if ($x === $y) {
                    $x++;
                }

                return G::num('Solve: x + y = '.($x + $y).' and x − y = '.($x - $y).'. Find x:', $x, [$y, $x + 1, $x - 1], '', 'Add both equations: 2x = '.(2 * $x)." ⇒ x = {$x}.", 'easy');
            },
            function () {
                $a1 = G::r(2, 5);
                $b1 = G::r(2, 5);
                $k = G::r(2, 4);

                return G::q("The pair {$a1}x + {$b1}y = 7 and ".($a1 * $k).'x + '.($b1 * $k).'y = '.(7 * $k).' has:', 'Infinitely many solutions', ['No solution', 'Unique solution', 'Exactly two solutions'], "a₁/a₂ = b₁/b₂ = c₁/c₂ = 1/{$k}, so the lines coincide.", 'medium');
            },
            function () {
                $a = G::r(2, 6);
                $b = G::r(2, 6);
                $k = G::r(2, 4);

                return G::num("For what value of p does {$a}x + {$b}y = 5 and px + ".($b * $k).'y = 9 have NO solution?', $a * $k, [$b * $k, $a, 0], '', "Parallel lines require {$a}/p = {$b}/".($b * $k).' ⇒ p = '.($a * $k).'.', 'hard');
            },
        );

        $g['Mathematics|Quadratic Formula & Discriminant Analysis'] = G::mix(
            function () {
                $a = G::r(1, 4);
                $b = G::r(2, 12);
                $c = G::r(1, 9);
                $d = $b * $b - 4 * $a * $c;

                return G::num('Find the discriminant Δ of '.G::quad($a, $b, $c).' = 0:', $d, [$b * $b + 4 * $a * $c, $b * $b - 2 * $a * $c, $b - 4 * $a * $c], '', "Δ = b² − 4ac = {$b}² − 4({$a})({$c}) = {$d}.", 'easy');
            },
            function () {
                $k = G::r(2, 9);

                return G::num('If x² − '.(2 * $k).'x + c = 0 has two equal real roots, find c:', $k * $k, [2 * $k, $k, 4 * $k * $k], '', 'Equal roots ⇒ b² − 4ac = 0 ⇒ ('.(2 * $k).')² − 4c = 0 ⇒ c = '.($k * $k).'.', 'medium');
            },
            function () {
                $r1 = G::r(1, 6);
                $r2 = G::r(1, 6);

                return G::q('The roots of '.G::quad(1, -($r1 + $r2), $r1 * $r2).' = 0 are:', "{$r1} and {$r2}", ["−{$r1} and −{$r2}", "{$r1} and −{$r2}", ($r1 + $r2).' and '.($r1 * $r2)], 'Sum = '.($r1 + $r2).', product = '.($r1 * $r2).'.', 'hard');
            },
        );

        $g['Mathematics|Fundamental Theorem of Arithmetic'] = G::mix(
            function () {
                $a = G::r(2, 12) * 6;
                $b = G::r(2, 12) * 4;
                $h = G::gcd($a, $b);

                return G::num("Find the HCF of {$a} and {$b}:", $h, [2 * $h, (int) ($a * $b / $h), $h + 2], '', "HCF({$a}, {$b}) = {$h}.", 'easy');
            },
            function () {
                $h = G::r(3, 15);
                $m = G::r(2, 6);
                $n = G::r(3, 7);
                if (G::gcd($m, $n) !== 1) {
                    $n = $m + 1;
                }
                $a = $h * $m;
                $b = $h * $n;
                $lcm = $h * $m * $n;

                return G::num("Given HCF({$a}, {$b}) = {$h}, find LCM({$a}, {$b}):", $lcm, [$a * $b, $h, $a + $b], '', "LCM = (a × b) / HCF = ({$a}×{$b})/{$h} = {$lcm}.", 'medium');
            },
            function () {
                $p = G::r(2, 5);
                $q = G::r(1, 4);

                return G::num('What is the exponent of 2 in the prime factorisation of '.((2 ** $p) * (3 ** $q)).'?', $p, [$q, $p + $q, 2 ** $p], '', ((2 ** $p) * (3 ** $q)).' = 2'.G::sup($p).' × 3'.G::sup($q).", so exponent of 2 is {$p}.", 'hard');
            },
        );

        $g['Mathematics|Relationship Between Zeroes & Coefficients'] = G::mix(
            function () {
                $a = G::r(1, 5);
                $b = G::r(-12, 12) ?: 3;
                $c = G::r(-9, 9) ?: 2;

                return G::q('Find the sum of zeroes of p(x) = '.G::quad($a, $b, $c).':', G::frac(-$b, $a), [G::frac($b, $a), G::frac($c, $a), G::frac(-$c, $a)], 'Sum of zeroes α + β = −b/a = '.G::frac(-$b, $a).'.', 'easy');
            },
            function () {
                $a = G::r(1, 5);
                $b = G::r(2, 9);
                $c = G::r(-12, 12) ?: 4;

                return G::q('Find the product of zeroes of p(x) = '.G::quad($a, $b, $c).':', G::frac($c, $a), [G::frac(-$c, $a), G::frac(-$b, $a), G::frac($b, $a)], 'Product αβ = c/a = '.G::frac($c, $a).'.', 'easy');
            },
            function () {
                $s = G::r(2, 11);
                $p = G::r(1, 12);

                return G::q("Find a quadratic polynomial whose sum of zeroes is {$s} and product of zeroes is {$p}:", "x² − {$s}x + {$p}", ["x² + {$s}x + {$p}", "x² − {$p}x + {$s}", "x² − {$s}x − {$p}"], "p(x) = x² − (sum)x + (product) = x² − {$s}x + {$p}.", 'medium');
            },
        );

        $g['Mathematics|Zeroes of Quadratic & Cubic Polynomials'] = G::mix(
            function () {
                $a = G::r(2, 9);
                $b = G::r(1, 15) * $a;

                return G::num("Find the zero of the linear polynomial p(x) = {$a}x + {$b}:", -$b / $a, [$b / $a, $a / $b, -$a], '', "{$a}x + {$b} = 0 ⇒ x = ".(-$b / $a).'.', 'easy');
            },
            function () {
                $r1 = G::r(1, 6);
                $r2 = G::r(1, 6);
                $r3 = G::r(1, 6);

                return G::num("For the cubic polynomial (x − {$r1})(x − {$r2})(x − {$r3}), what is the sum of its three zeroes?", $r1 + $r2 + $r3, [$r1 * $r2 * $r3, -($r1 + $r2 + $r3), $r1 + $r2], '', "Sum of zeroes = {$r1} + {$r2} + {$r3} = ".($r1 + $r2 + $r3).'.', 'medium');
            },
            function () {
                $k = G::r(2, 9);

                return G::q('Find the zeroes of p(x) = x² − '.($k * $k).':', "{$k} and −{$k}", ["{$k} only", "0 and {$k}", ($k * $k).' and −'.($k * $k)], 'x² = '.($k * $k)." ⇒ x = ±{$k}.", 'easy');
            },
        );

        $g['Mathematics|Mean of Grouped Data (Assumed Mean & Step Deviation)'] = G::mix(
            function () {
                $lo = G::r(0, 5) * 10;
                $hi = $lo + 10;

                return G::num("Find the class mark of the class interval {$lo}–{$hi}:", ($lo + $hi) / 2, [$hi - $lo, $lo, $hi], '', "Class mark = ({$lo} + {$hi})/2 = ".(($lo + $hi) / 2).'.', 'easy');
            },
            function () {
                $a = G::pick([25, 35, 45, 55]);
                $sumF = G::pick([20, 25, 40, 50]);
                $sumFd = G::r(-4, 6) * $sumF;
                $mean = $a + $sumFd / $sumF;

                return G::num("Using Assumed Mean method with A = {$a}, Σfᵢ = {$sumF}, and Σfᵢdᵢ = {$sumFd}, find the mean:", $mean, [$a - $sumFd / $sumF, $a + $sumFd, $mean + 5], '', "Mean = A + (Σfᵢdᵢ / Σfᵢ) = {$a} + ({$sumFd}/{$sumF}) = {$mean}.", 'medium');
            },
            function () {
                $a = G::pick([25, 35, 50]);
                $h = G::pick([10, 20]);
                $sumF = G::pick([20, 40]);
                $sumFu = G::r(-3, 5) * 4;
                $mean = $a + $h * ($sumFu / $sumF);

                return G::num("In Step-Deviation method: A = {$a}, h = {$h}, Σfᵢ = {$sumF}, Σfᵢuᵢ = {$sumFu}. Find the mean:", round($mean, 2), [round($a + $sumFu / $sumF, 2), $a + $h, round($a - $h * ($sumFu / $sumF), 2)], '', 'x̄ = A + h(Σfᵢuᵢ / Σfᵢ) = '.G::f($mean).'.', 'hard');
            },
        );

        $g['Mathematics|Mode & Median of Grouped Data'] = G::mix(
            function () {
                $mean = G::r(20, 50);
                $med = $mean + G::r(1, 5);
                $mode = 3 * $med - 2 * $mean;

                return G::num("Using the empirical relation, if Mean = {$mean} and Median = {$med}, find Mode:", $mode, [2 * $med - $mean, 3 * $mean - 2 * $med, ($mean + $med) / 2], '', "Mode = 3(Median) − 2(Mean) = 3({$med}) − 2({$mean}) = {$mode}.", 'easy');
            },
            function () {
                $l = G::pick([10, 20, 30, 40]);
                $h = 10;
                $f1 = G::r(12, 20);
                $f0 = G::r(4, 10);
                $f2 = G::r(4, 10);
                $mode = $l + (($f1 - $f0) / (2 * $f1 - $f0 - $f2)) * $h;

                return G::num("For modal class {$l}–".($l + $h).", f₁ = {$f1}, f₀ = {$f0}, f₂ = {$f2}. Find the mode (to 1 d.p.):", round($mode, 1), [round($l + $h / 2, 1), round($l + (($f1 - $f2) / ($f1 + $f0)) * $h, 1), $l], '', 'Mode = l + [(f₁−f₀)/(2f₁−f₀−f₂)]h = '.G::f($mode, 1).'.', 'hard', 1);
            },
            G::conceptBank('Grouped Median & Mode', [
                ['Modal Class', 'The class interval having the highest frequency in a grouped distribution', 'Used in Mode formula', 'easy'],
                ['Median Class', 'The class whose cumulative frequency is just greater than or equal to n/2', 'Used in Median formula', 'easy'],
                ['Cumulative Frequency (cf)', 'Running total of frequencies up to the upper limit of a class', 'Needed to locate median', 'easy'],
                ['Class Size (h)', 'Difference between upper and lower class limits of a continuous interval', 'Width of each class', 'easy'],
            ])
        );

        $g['Mathematics|Theoretical Probability & Event Outcomes'] = G::mix(
            function () {
                $r = G::r(2, 12);
                $b = G::r(2, 12);
                $g = G::r(1, 8);
                $tot = $r + $b + $g;

                return G::q("A box contains {$r} red, {$b} blue and {$g} green balls. Find the probability of drawing a red ball:", G::frac($r, $tot), [G::frac($b, $tot), G::frac($g, $tot), G::frac($r + $b, $tot)], "P(red) = {$r}/{$tot} = ".G::frac($r, $tot).'.', 'easy');
            },
            function () {
                $n = G::r(12, 40);
                $k = G::pick([3, 4, 5, 6]);
                $fav = intdiv($n, $k);

                return G::q("A number is chosen at random from 1 to {$n}. What is the probability it is divisible by {$k}?", G::frac($fav, $n), [G::frac($fav + 1, $n), G::frac(max(1, $fav - 1), $n), G::frac(1, $k)], "Multiples of {$k} up to {$n}: {$fav} ⇒ P = ".G::frac($fav, $n).'.', 'medium');
            },
            function () {
                $n = G::r(2, 8);

                return G::q("If {$n} fair coins are tossed together, how many total equally likely outcomes are there?", (string) (2 ** $n), [(string) (2 * $n), (string) ($n * $n), (string) (2 ** ($n + 1))], "2^{$n} = ".(2 ** $n).' outcomes.', 'hard');
            },
        );

        $g['Mathematics|Heights & Distances (Angle of Elevation/Depression)'] = G::mix(
            function () {
                $d = G::r(10, 80);

                return G::num("From a point {$d} m away from the foot of a tower, the angle of elevation of its top is 45°. Find the tower's height:", $d, [$d * 2, $d / 2, $d + 10], ' m', "tan 45° = h/{$d} = 1 ⇒ h = {$d} m.", 'easy');
            },
            function () {
                $h = G::r(5, 25) * 2;

                return G::num("A ladder leans against a wall making 30° with the ground. If the top reaches {$h} m high, find the ladder's length:", 2 * $h, [$h, $h / 2, 3 * $h], ' m', "sin 30° = {$h}/L = ½ ⇒ L = ".(2 * $h).' m.', 'medium');
            },
            function () {
                $d = G::r(10, 50);

                return G::q("The angle of elevation of the top of a tower from {$d} m away is 60°. Its height is:", "{$d}√3 m", ["{$d}/√3 m", "{$d} m", "2{$d} m"], "h = d × tan 60° = {$d}√3 m.", 'hard');
            },
        );

        $g['Mathematics|Trigonometric Identities (sin²θ + cos²θ = 1)'] = G::mix(
            function () {
                $a = G::r(2, 40);

                return G::num("Evaluate {$a} sin²θ + {$a} cos²θ:", $a, [$a * 2, 1, 0], '', "{$a}(sin²θ + cos²θ) = {$a}(1) = {$a}.", 'easy');
            },
            function () {
                $k = G::r(2, 40);

                return G::num("Evaluate {$k} sec²θ − {$k} tan²θ:", $k, [0, 1, -$k], '', "Since sec²θ − tan²θ = 1, the value is {$k}(1) = {$k}.", 'medium');
            },
            function () {
                $k = G::r(2, 35);

                return G::num("Evaluate {$k} cosec²θ − {$k} cot²θ:", $k, [0, 1, -$k], '', "Since cosec²θ − cot²θ = 1, the value is {$k}.", 'medium');
            },
            function () {
                $deg = G::r(5, 85);

                return G::num("Evaluate sin²({$deg}°) + cos²({$deg}°):", 1, [0, 2, 0.5], '', 'For any angle θ, sin²θ + cos²θ = 1.', 'hard');
            },
        );

        $g['Mathematics|Trigonometric Ratios & Specific Angles'] = G::mix(
            function () {
                $n = G::r(2, 35);

                return G::num("Evaluate {$n}(sin 30° + cos 60°):", $n, [$n / 2, 2 * $n, 1], '', "sin 30° + cos 60° = ½ + ½ = 1 ⇒ {$n} × 1 = {$n}.", 'easy');
            },
            function () {
                $m = G::r(1, 15);
                $k = G::r(1, 15);

                return G::num("Evaluate {$m} tan²45° + {$k} sin²90°:", $m + $k, [$m * $k, abs($m - $k), 2 * $m + $k], '', "tan 45° = 1 and sin 90° = 1 ⇒ {$m}(1) + {$k}(1) = ".($m + $k).'.', 'medium');
            },
            function () {
                $k = G::r(1, 10);
                [$a, $b, $c] = [3 * $k, 4 * $k, 5 * $k];

                return G::q("In a right triangle with opposite = {$a}, adjacent = {$b}, hypotenuse = {$c}, find tan θ:", G::frac($a, $b), [G::frac($b, $a), G::frac($a, $c), G::frac($b, $c)], 'tan θ = opposite / adjacent = '.G::frac($a, $b).'.', 'hard');
            },
        );

        /* ========================================================= SENIOR SECONDARY & JEE (11-12, JEE, BITSAT) */
        $g['Mathematics|Sets, Subsets, Power Set & Cartesian Product'] = G::mix(
            function () {
                $n = G::r(2, 7);

                return G::num("A set A has {$n} elements. How many elements are in its power set P(A)?", 2 ** $n, [$n * 2, $n * $n, (2 ** $n) - 1], '', "|P(A)| = 2ⁿ = 2^{$n} = ".(2 ** $n).'.', 'easy');
            },
            function () {
                $n = G::r(3, 8);

                return G::num("How many proper subsets does a set with {$n} elements have?", (2 ** $n) - 1, [2 ** $n, (2 ** $n) - 2, $n], '', 'Proper subsets = 2ⁿ − 1 = '.((2 ** $n) - 1).'.', 'medium');
            },
            function () {
                $m = G::r(2, 7);
                $n = G::r(3, 8);

                return G::num("If n(A) = {$m} and n(B) = {$n}, find n(A × B):", $m * $n, [$m + $n, 2 ** ($m + $n), $m ** $n], '', "n(A × B) = n(A) × n(B) = {$m} × {$n} = ".($m * $n).'.', 'easy');
            },
            function () {
                $na = G::r(15, 35);
                $nb = G::r(15, 35);
                $ni = G::r(4, 12);

                return G::num("If n(A) = {$na}, n(B) = {$nb}, and n(A ∩ B) = {$ni}, find n(A ∪ B):", $na + $nb - $ni, [$na + $nb, $na + $nb + $ni, abs($na - $nb)], '', 'n(A ∪ B) = n(A) + n(B) − n(A ∩ B) = '.($na + $nb - $ni).'.', 'hard');
            },
        );

        $g['Mathematics|Types of Relations (Reflexive, Symmetric, Transitive, Equivalence)'] = G::mix(
            function () {
                $n = G::r(2, 5);

                return G::num("How many total relations can be defined on a set A with {$n} elements?", 2 ** ($n * $n), [2 ** $n, $n * $n, (2 ** ($n * $n)) - 1], '', 'Number of relations = 2^(n²) = 2^('.($n * $n).') = '.(2 ** ($n * $n)).'.', 'medium');
            },
            G::conceptBank('Relations on a Set', [
                ['Reflexive Relation', '(a, a) ∈ R for every element a ∈ A', 'Every element relates to itself', 'easy'],
                ['Symmetric Relation', 'Whenever (a, b) ∈ R, then (b, a) ∈ R as well', 'Order can be reversed', 'easy'],
                ['Transitive Relation', 'If (a, b) ∈ R and (b, c) ∈ R, then (a, c) ∈ R', 'Chain rule for relations', 'easy'],
                ['Equivalence Relation', 'A relation that is simultaneously reflexive, symmetric and transitive', 'Partitions the set into equivalence classes', 'medium'],
                ['Anti-symmetric Relation', 'If (a, b) ∈ R and (b, a) ∈ R, then a = b', 'Example: ≤ on real numbers', 'hard'],
                ['Universal Relation', 'R = A × A, containing all ordered pairs', 'Largest possible relation on A', 'easy'],
                ['Empty (Void) Relation', 'R = ∅, where no element relates to any element', 'Smallest relation on A', 'easy'],
                ['Identity Relation', 'I_A = {(a, a) : a ∈ A} and nothing else', 'Always an equivalence relation', 'medium'],
                ['Congruence Modulo n', 'a ≡ b (mod n) meaning n divides (a − b)', 'Classic equivalence relation on integers', 'hard'],
                ['Perpendicularity on Lines', 'Symmetric, but neither reflexive nor transitive', 'l₁ ⊥ l₂ ⇒ l₂ ⊥ l₁', 'hard'],
                ['Parallelism on Lines', 'Reflexive, symmetric and transitive (equivalence relation)', 'Same direction', 'medium'],
                ['Subset Relation (⊆)', 'Reflexive and transitive, but not symmetric', 'Partial order on sets', 'hard'],
            ])
        );

        $g['Mathematics|Domain, Range & Graphs of Real Functions'] = G::mix(
            function () {
                $a = G::r(2, 35);

                return G::q("Find the domain of f(x) = 1 / (x − {$a}):", "R − {{$a}}", ['R', "[{$a}, ∞)", "({$a}, ∞)"], "Denominator x − {$a} ≠ 0 ⇒ x ≠ {$a}.", 'easy');
            },
            function () {
                $a = G::r(1, 35);

                return G::q("Find the domain of f(x) = √(x − {$a}):", "[{$a}, ∞)", ["({$a}, ∞)", "R − {{$a}}", "(−∞, {$a}]"], "Require x − {$a} ≥ 0 ⇒ x ≥ {$a}.", 'medium');
            },
            function () {
                $c = G::r(2, 35);

                return G::q("Find the range of f(x) = x² + {$c} for all real x:", "[{$c}, ∞)", ['R', '(0, ∞)', "[0, {$c}]"], "Since x² ≥ 0, f(x) ≥ {$c}.", 'hard');
            },
        );

        $g['Mathematics|Trigonometric Equations, General Solutions & Angle Addition Formulas'] = G::mix(
            function () {
                $a = G::r(1, 6) * 15;
                $b = G::r(1, 4) * 15;

                return G::q("Using sin(A+B) = sinA cosB + cosA sinB, simplify sin({$a}°)cos({$b}°) + cos({$a}°)sin({$b}°):", 'sin '.($a + $b).'°', ['cos '.($a + $b).'°', 'sin '.abs($a - $b).'°', 'tan '.($a + $b).'°'], 'sin(A+B) identity gives sin('.($a + $b).'°).', 'easy');
            },
            function () {
                $k = G::r(2, 7);

                return G::q("If sin({$k}x) = 0, what is the general solution for x?", "nπ/{$k}, n ∈ Z", ["2nπ/{$k}, n ∈ Z", "(2n+1)π/(2{$k}), n ∈ Z", 'nπ, n ∈ Z'], "sin θ = 0 ⇒ θ = nπ ⇒ x = nπ/{$k}.", 'medium');
            },
            G::conceptBank('Trigonometric Equations & Formulas', [
                ['sin θ = sin α', 'θ = nπ + (−1)ⁿα, n ∈ Z', 'General solution for sine', 'medium'],
                ['cos θ = cos α', 'θ = 2nπ ± α, n ∈ Z', 'General solution for cosine', 'medium'],
                ['tan θ = tan α', 'θ = nπ + α, n ∈ Z', 'General solution for tangent', 'medium'],
                ['cos(A + B)', 'cos A cos B − sin A sin B', 'Angle addition for cosine', 'easy'],
                ['sin 2A', '2 sin A cos A = 2 tan A / (1 + tan²A)', 'Double angle sine', 'easy'],
                ['cos 2A', 'cos²A − sin²A = 1 − 2 sin²A = 2 cos²A − 1', 'Double angle cosine', 'easy'],
                ['tan(A + B)', '(tan A + tan B) / (1 − tan A tan B)', 'Tangent addition formula', 'medium'],
                ['Principal Solution Range', '0 ≤ x < 2π', 'Solutions in one full circle', 'easy'],
                ['Maximum of a cos θ + b sin θ', '√(a² + b²)', 'Minimum is −√(a² + b²)', 'hard'],
                ['sin²θ = sin²α', 'θ = nπ ± α, n ∈ Z', 'Same for cos² and tan²', 'hard'],
            ])
        );

        $g['Mathematics|Complex Numbers, Argand Plane & Polar Representation'] = G::mix(
            function () {
                [$a, $b, $r] = G::pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10], [7, 24, 25]]);

                return G::num("Find the modulus |z| of z = {$a} + {$b}i:", $r, [$a + $b, $a * $b, $r * $r], '', "|z| = √({$a}² + {$b}²) = {$r}.", 'easy');
            },
            function () {
                $n = G::r(10, 51);
                $ans = match ($n % 4) {
                    0 => '1', 1 => 'i', 2 => '−1', 3 => '−i'
                };

                return G::q('Evaluate i'.G::sup($n).':', $ans, array_values(array_diff(['1', 'i', '−1', '−i'], [$ans])), "Divide exponent {$n} by 4: remainder is ".($n % 4)." ⇒ {$ans}.", 'medium');
            },
            function () {
                $a = G::r(2, 9);
                $b = G::r(2, 9);

                return G::q("Find the conjugate of z = {$a} − {$b}i:", "{$a} + {$b}i", ["−{$a} + {$b}i", "−{$a} − {$b}i", "{$b} + {$a}i"], "Replace i with −i to get {$a} + {$b}i.", 'easy');
            },
        );

        $g['Mathematics|Complex Numbers: Modulus, Argument & De Moivres Theorem'] = G::mix(
            function () {
                $k = G::r(2, 15);
                $m = G::r(2, 15);

                return G::num("If |z₁| = {$k} and |z₂| = {$m}, find |z₁z₂|:", $k * $m, [$k + $m, abs($k - $m) ?: 1, ($k + $m) * 2], '', "|z₁z₂| = |z₁||z₂| = {$k} × {$m} = ".($k * $m).'.', 'easy');
            },
            function () {
                $n = G::r(2, 30);

                return G::q("By De Moivre's Theorem, (cos θ + i sin θ)".G::sup($n).' equals:', "cos({$n}θ) + i sin({$n}θ)", ["cos(θ/{$n}) + i sin(θ/{$n})", 'cosⁿθ + i sinⁿθ', "cos({$n}θ) − i sin({$n}θ)"], '(cos θ + i sin θ)ⁿ = cos(nθ) + i sin(nθ).', 'medium');
            },
            function () {
                [$a, $b, $r] = G::pick([[3, 4, 5], [5, 12, 13], [8, 15, 17]]);
                $k = G::r(1, 5);

                return G::num('Find |( '.($a * $k).' + '.($b * $k).'i )²|:', ($r * $k) ** 2, [$r * $k, ($a + $b) * $k, 2 * $r * $k], '', '|z²| = |z|² = ('.($r * $k).')² = '.(($r * $k) ** 2).'.', 'hard');
            },
        );

        $g['Mathematics|Roots of Unity & Geometry in the Complex Plane'] = G::mix(
            function () {
                $k = G::r(2, 30);

                return G::num("If 1, ω, ω² are cube roots of unity, find the value of {$k}(1 + ω + ω²):", 0, [$k, 3 * $k, -$k], '', "Since 1 + ω + ω² = 0, {$k}×0 = 0.", 'easy');
            },
            function () {
                $n = G::r(1, 35) * 3;

                return G::num('If ω is a non-real cube root of unity, evaluate ω'.G::sup($n).' + ω'.G::sup($n + 1).' + ω'.G::sup($n + 2).':', 0, [1, 3, -1], '', 'Three consecutive powers of ω always sum to 0.', 'medium');
            },
            function () {
                $n = G::r(4, 30);

                return G::num("The {$n}th roots of unity lie on the unit circle and form a regular polygon of how many sides?", $n, [$n - 1, 2 * $n, $n + 1], ' sides', "There are {$n} evenly spaced points on |z| = 1.", 'hard');
            },
        );

        $g['Mathematics|Quadratic Equations & Roots Location'] = G::mix(
            function () {
                $a = G::r(1, 5);
                $b = G::r(2, 9);
                $c = G::r(1, 7);

                return G::q('If α, β are roots of '.G::quad($a, -$b, $c).' = 0, find α² + β²:', G::frac($b * $b - 2 * $a * $c, $a * $a), [G::frac($b * $b, $a * $a), G::frac($b * $b + 2 * $a * $c, $a * $a), G::frac($c, $a)], 'α² + β² = (α+β)² − 2αβ.', 'medium');
            },
            function () {
                $a = G::r(2, 9);

                return G::q("If both roots of x² + bx + c = 0 exceed k = {$a}, which condition MUST hold?", "f({$a}) > 0 and −b/2 > {$a} and D ≥ 0", ["f({$a}) < 0 only", 'D < 0', "−b/2 < {$a}"], 'For both roots > k with leading coeff > 0: D ≥ 0, vertex > k, f(k) > 0.', 'hard');
            },
            function () {
                $r = G::r(2, 8);

                return G::q("If x² + ax + b = 0 has real coefficients and one root is {$r} + 2i, what is the other root?", "{$r} − 2i", ["−{$r} + 2i", "−{$r} − 2i", "{$r} + 2i"], 'Complex roots of real polynomials always occur in conjugate pairs.', 'easy');
            },
        );

        $g['Mathematics|Binomial Theorem for Positive Integral Index'] = G::mix(
            function () {
                $n = G::r(4, 40);

                return G::num('How many terms are in the expansion of (x + y)'.G::sup($n).'?', $n + 1, [$n, $n - 1, 2 * $n], ' terms', 'An expansion of power n has n + 1 terms.', 'easy');
            },
            function () {
                $n = G::r(3, 18);

                return G::num("Find the sum of all binomial coefficients ⁿC₀ + ⁿC₁ + … + ⁿCₙ for n = {$n}:", 2 ** $n, [$n * 2, 2 ** ($n - 1), $n * $n], '', "Set x = 1, y = 1: (1 + 1)ⁿ = 2^{$n} = ".(2 ** $n).'.', 'medium');
            },
            function () {
                $n = G::r(2, 22) * 2;

                return G::num('Which term is the middle term in the expansion of (x + a)'.G::sup($n).'? (Give term number)', intdiv($n, 2) + 1, [intdiv($n, 2), $n, $n + 1], 'th term', "Since n = {$n} is even, middle term is (n/2 + 1)th = ".(intdiv($n, 2) + 1).'th term.', 'hard');
            },
        );

        $g['Mathematics|Binomial Theorem & Sequence and Series (AP, GP, HP)'] = G::mix(
            function () {
                $a = G::r(2, 6);
                $r = G::r(2, 4);
                $n = G::r(3, 5);

                return G::num("Find the {$n}th term of the GP with first term {$a} and common ratio {$r}:", $a * ($r ** ($n - 1)), [$a * ($r ** $n), $a + ($n - 1) * $r, $a * $r * $n], '', "Tₙ = arⁿ⁻¹ = {$a} × {$r}^".($n - 1).' = '.($a * ($r ** ($n - 1))).'.', 'easy');
            },
            function () {
                $a = G::r(4, 24);
                $rDen = G::pick([2, 3, 4]);
                $sum = ($a * $rDen) / ($rDen - 1);

                return G::num("Find the sum to infinity of the GP: {$a} + {$a}/{$rDen} + {$a}/".($rDen * $rDen).' + …', round($sum, 2), [round($sum / 2, 2), $a * $rDen, $a], '', "S∞ = a/(1−r) = {$a}/(1 − 1/{$rDen}) = ".G::f($sum).'.', 'medium');
            },
            function () {
                $a = G::r(2, 8) * 2;
                $b = G::r(2, 8) * 2;
                $am = ($a + $b) / 2;

                return G::num("The arithmetic mean of {$a} and {$b} is:", $am, [sqrt($a * $b), $a + $b, (2 * $a * $b) / ($a + $b)], '', "AM = ({$a} + {$b})/2 = {$am}.", 'easy');
            },
        );

        $g['Mathematics|Principle of Mathematical Induction & Binomial Coefficients Combinations'] = G::mix(
            function () {
                $n = G::r(5, 22);
                $r = G::r(2, 4);
                $val = 1;
                for ($k = 0; $k < $r; $k++) {
                    $val = intdiv($val * ($n - $k), $k + 1);
                }

                return G::num("Evaluate ⁿCᵣ for n = {$n}, r = {$r}:", $val, [$val * $r, $n * $r, $val + $n], '', "{$n}C{$r} = {$val}.", 'medium');
            },
            function () {
                $n = G::r(6, 35);
                $r = G::r(2, $n - 2);

                return G::num("Using Pascal's identity, ⁿCᵣ + ⁿCᵣ₋₁ equals (n+1)Cᵣ. For n = {$n}, what is the upper index of the result?", $n + 1, [$n, $n - 1, 2 * $n], '', 'ⁿCᵣ + ⁿCᵣ₋₁ = ⁿ⁺¹Cᵣ, so upper index is '.($n + 1).'.', 'easy');
            },
            G::conceptBank('Mathematical Induction', [
                ['Base Case', 'Verify that statement P(n) holds true for the smallest valid integer (usually n = 1)', 'Step 1 of induction', 'easy'],
                ['Inductive Hypothesis', 'Assume that statement P(k) holds for an arbitrary integer k ≥ 1', 'Step 2 of induction', 'easy'],
                ['Inductive Step', 'Prove that P(k) implies P(k + 1)', 'Step 3 of induction', 'easy'],
                ['Strong Induction', 'Assume P(1), P(2), …, P(k) all hold to prove P(k + 1)', 'Complete induction', 'hard'],
            ])
        );

        $g['Mathematics|Permutations, Combinations & Fundamental Principle of Counting'] = G::mix(
            function () {
                $n = G::r(4, 10);
                $fact = 1;
                for ($k = 2; $k <= $n; $k++) {
                    $fact *= $k;
                }

                return G::num("In how many ways can {$n} distinct books be arranged on a shelf?", $fact, [$n * $n, 2 ** $n, intdiv($fact, 2)], ' ways', "{$n}! = {$fact} ways.", 'easy');
            },
            function () {
                $n = G::r(5, 35);

                return G::num("In a room of {$n} people, everyone shakes hands with everyone else once. Total handshakes = ⁿC₂:", intdiv($n * ($n - 1), 2), [$n * ($n - 1), $n * $n, intdiv($n * ($n + 1), 2)], ' handshakes', "{$n}C₂ = {$n}({$n}−1)/2 = ".intdiv($n * ($n - 1), 2).'.', 'medium');
            },
            function () {
                $m = G::r(3, 15);
                $n = G::r(3, 15);

                return G::num("There are {$m} routes from A to B and {$n} routes from B to C. How many routes go from A to C via B?", $m * $n, [$m + $n, $m ** 2, $m * $n + 1], ' routes', "By Multiplication Principle: {$m} × {$n} = ".($m * $n).'.', 'easy');
            },
        );

        $g['Mathematics|Permutations, Combinations & Probability'] = $g['Mathematics|Permutations, Combinations & Fundamental Principle of Counting'];

        $g['Mathematics|Straight Lines, Slope, Angle between Lines & Distance from a Point'] = G::mix(
            function () {
                $x1 = G::r(1, 5);
                $y1 = G::r(1, 6);
                $dx = G::r(1, 4);
                $m = G::r(2, 6);
                $x2 = $x1 + $dx;
                $y2 = $y1 + $m * $dx;

                return G::num("Find the slope of the line joining ({$x1}, {$y1}) and ({$x2}, {$y2}):", $m, [-$m, $dx, $m + 1], '', "m = ({$y2}−{$y1})/({$x2}−{$x1}) = {$m}.", 'easy');
            },
            function () {
                $m = G::r(2, 9);

                return G::q("A line has slope {$m}. What is the slope of any line perpendicular to it?", "−1/{$m}", ["1/{$m}", "{$m}", "−{$m}"], "Perpendicular slopes satisfy m₁m₂ = −1 ⇒ m₂ = −1/{$m}.", 'medium');
            },
            function () {
                [$a, $b, $r] = G::pick([[3, 4, 5], [5, 12, 13], [8, 15, 17]]);
                $c = $r * G::r(1, 4);

                return G::num("Find the perpendicular distance of the origin (0, 0) from the line {$a}x + {$b}y − {$c} = 0:", $c / $r, [$c, $c / ($a + $b), $r], '', "d = |−{$c}| / √({$a}²+{$b}²) = {$c}/{$r} = ".($c / $r).'.', 'hard');
            },
        );

        $g['Mathematics|Straight Lines & Pair of Lines Equations'] = G::mix(
            $g['Mathematics|Straight Lines, Slope, Angle between Lines & Distance from a Point'],
            function () {
                $h = G::r(3, 9);
                $a = G::r(1, 4);
                $b = G::r(1, 4);

                return G::q('The homogeneous equation ax² + 2hxy + by² = 0 represents two coincident lines when:', 'h² = ab', ['h² > ab', 'h² < ab', 'a + b = 0'], 'Condition for coincident lines is h² − ab = 0.', 'medium');
            }
        );

        $g['Mathematics|Circles: Tangents, Normals & Radical Axis'] = G::mix(
            function () {
                $h = G::r(-5, 5);
                $k = G::r(-5, 5);
                $r = G::r(2, 9);

                return G::num("Find the radius of the circle (x − {$h})² + (y − {$k})² = ".($r * $r).':', $r, [$r * $r, 2 * $r, $r + 1], '', "Comparing with (x−h)² + (y−k)² = r², r = {$r}.", 'easy');
            },
            function () {
                $g = G::r(1, 6);
                $f = G::r(1, 6);

                return G::q('The centre of the circle x² + y² + '.(2 * $g).'x + '.(2 * $f).'y + 1 = 0 is:', "(−{$g}, −{$f})", ["({$g}, {$f})", '(−'.(2 * $g).', −'.(2 * $f).')', "({$f}, {$g})"], "Centre is (−g, −f) = (−{$g}, −{$f}).", 'medium');
            },
            G::conceptBank('Circle Tangents & Radical Axis', [
                ['Radical Axis of Two Circles', 'S₁ − S₂ = 0, the locus of points with equal tangent lengths to both circles', 'Perpendicular to line of centres', 'medium'],
                ['Orthogonal Circles Condition', '2g₁g₂ + 2f₁f₂ = c₁ + c₂', 'Circles intersect at 90°', 'hard'],
                ['Tangent at (x₁, y₁) on x²+y²=r²', 'xx₁ + yy₁ = r²', 'T = 0 form', 'easy'],
                ['Director Circle of x²+y²=r²', 'x² + y² = 2r² (radius r√2)', 'Locus of perpendicular tangents', 'hard'],
            ])
        );

        $g['Mathematics|Conic Sections: Circles, Parabolas, Ellipses & Hyperbolas'] = G::mix(
            function () {
                $a = G::r(2, 35);

                return G::num('Find the length of the latus rectum of the parabola y² = '.(4 * $a).'x:', 4 * $a, [$a, 2 * $a, 8 * $a], '', 'Comparing with y² = 4ax, latus rectum = 4a = '.(4 * $a).'.', 'easy');
            },
            function () {
                $a = G::r(2, 30);

                return G::num('Find the focus x-coordinate (a, 0) of the parabola y² = '.(4 * $a).'x:', $a, [4 * $a, 2 * $a, -$a], '', '4a = '.(4 * $a)." ⇒ focus is ({$a}, 0).", 'medium');
            },
            function () {
                [$a, $b, $c] = G::pick([[5, 4, 3], [13, 12, 5], [10, 8, 6], [17, 15, 8], [25, 24, 7], [26, 24, 10]]);

                return G::q('For the ellipse x²/'.($a * $a).' + y²/'.($b * $b).' = 1, find its eccentricity e:', G::frac($c, $a), [G::frac($b, $a), G::frac($a, $c), G::frac($c, $b)], "c = √(a²−b²) = {$c} ⇒ e = c/a = ".G::frac($c, $a).'.', 'medium');
            },
            function () {
                $a = G::r(3, 18);
                $b = G::r(2, $a - 1);

                return G::num('For the ellipse x²/'.($a * $a).' + y²/'.($b * $b).' = 1, find the length of its major axis:', 2 * $a, [$a, 2 * $b, $a * $a], '', "Major axis = 2a = 2({$a}) = ".(2 * $a).'.', 'easy');
            },
        );

        $g['Mathematics|Conics: Parabola, Ellipse & Hyperbola Standard Forms'] = $g['Mathematics|Conic Sections: Circles, Parabolas, Ellipses & Hyperbolas'];

        $g['Mathematics|Director Circle, Auxiliary Circle & Asymptotes of Hyperbola'] = G::mix(
            G::conceptBank('Advanced Conics', [
                ['Auxiliary Circle of x²/a² + y²/b² = 1', 'x² + y² = a² (circle on the major axis as diameter)', 'Radius = a', 'easy'],
                ['Director Circle of Ellipse', 'x² + y² = a² + b²', 'Locus of perpendicular tangents', 'medium'],
                ['Director Circle of Hyperbola', 'x² + y² = a² − b² (exists when a > b)', 'Locus of perpendicular tangents', 'hard'],
                ['Asymptotes of Hyperbola x²/a² − y²/b² = 1', 'y = ±(b/a)x (or x²/a² − y²/b² = 0)', 'Tangent at infinity', 'medium'],
                ['Rectangular Hyperbola Eccentricity', 'e = √2 (when a = b and asymptotes are perpendicular)', 'Asymptotes at 90°', 'easy'],
                ['Director Line of Parabola', 'The directrix itself (x + a = 0 for y² = 4ax)', 'Perpendicular tangents meet on directrix', 'medium'],
            ]),
            function () {
                $a = G::r(4, 12);
                $b = G::r(2, $a - 1);

                return G::num('Find the radius² of the director circle of the ellipse x²/'.($a * $a).' + y²/'.($b * $b).' = 1:', $a * $a + $b * $b, [$a * $a - $b * $b, $a * $a, $a + $b], '', 'Director circle is x² + y² = a² + b² = '.($a * $a + $b * $b).'.', 'hard');
            }
        );

        $g['Mathematics|Pole and Polar & Chord with Midpoint Formulas'] = G::mix(
            G::conceptBank('Pole, Polar & Chords', [
                ['Chord with Midpoint (x₁, y₁)', 'T = S₁ for any conic section', 'Universal midpoint chord formula', 'medium'],
                ['Polar of (x₁, y₁) w.r.t. x² + y² = a²', 'xx₁ + yy₁ = a² (T = 0)', 'Matches tangent form when point lies on circle', 'easy'],
                ['Conjugate Points w.r.t. a Conic', 'Two points where the polar of one passes through the other', 'T₁₂ = 0', 'hard'],
                ['Chord of Contact from External Point (x₁, y₁)', 'T = 0', 'Joins points of tangency', 'easy'],
                ['Polar of the Centre of a Circle', 'Line at infinity', 'Centre has x₁=y₁=0', 'hard'],
                ['Polar of Focus of a Conic', 'The corresponding directrix', 'Fundamental conic property', 'medium'],
            ]),
            function () {
                $x1 = G::r(2, 12);
                $y1 = G::r(2, 12);
                $r = G::r(2, 9);

                return G::q("Write the polar of ({$x1}, {$y1}) with respect to the circle x² + y² = ".($r * $r).':', "{$x1}x + {$y1}y = ".($r * $r), ["{$y1}x + {$x1}y = ".($r * $r), "{$x1}x − {$y1}y = ".($r * $r), "{$x1}x + {$y1}y = {$r}"], 'Using T = 0: xx₁ + yy₁ = r².', 'medium');
            },
            function () {
                $x1 = G::r(1, 9);
                $y1 = G::r(1, 9);

                return G::num("For x² + y² = 100, the chord with midpoint ({$x1}, {$y1}) has equation {$x1}x + {$y1}y = k. Find k:", $x1 * $x1 + $y1 * $y1, [100, $x1 + $y1, 100 - $x1 * $x1], '', "T = S₁ ⇒ {$x1}x + {$y1}y = {$x1}² + {$y1}² = ".($x1 * $x1 + $y1 * $y1).'.', 'hard');
            }
        );

        $g['Mathematics|Matrix Multiplication, Transpose & Invertible Matrices'] = G::mix(
            function () {
                $m = G::r(2, 5);
                $n = G::r(2, 5);
                $p = G::r(2, 5);

                return G::q("If matrix A is of order {$m}×{$n} and B is of order {$n}×{$p}, what is the order of AB?", "{$m}×{$p}", ["{$n}×{$n}", "{$p}×{$m}", "{$m}×{$n}"], "Inner dimensions {$n} match, giving order {$m}×{$p}.", 'easy');
            },
            function () {
                $a = G::r(1, 5);
                $b = G::r(1, 5);
                $c = G::r(1, 5);
                $d = G::r(1, 5);

                return G::num("Find the trace of the 2×2 matrix [[{$a}, {$b}], [{$c}, {$d}]]:", $a + $d, [$b + $c, $a * $d - $b * $c, $a + $b + $c + $d], '', "Trace = sum of main diagonal elements = {$a} + {$d} = ".($a + $d).'.', 'easy');
            },
            G::conceptBank('Matrices & Invertibility', [
                ['(AB)ᵀ', 'BᵀAᵀ (Reversal law for transpose)', 'Order swaps', 'easy'],
                ['(AB)⁻¹', 'B⁻¹A⁻¹ (when A and B are invertible)', 'Order swaps', 'easy'],
                ['Symmetric Matrix', 'Aᵀ = A', 'Symmetric across main diagonal', 'easy'],
                ['Skew-Symmetric Matrix', 'Aᵀ = −A (all diagonal entries are 0)', 'Zero diagonal', 'medium'],
                ['Invertible Square Matrix', 'A⁻¹ exists if and only if |A| ≠ 0 (non-singular)', 'Det ≠ 0', 'medium'],
                ['Orthogonal Matrix', 'AᵀA = I, so A⁻¹ = Aᵀ and |A| = ±1', 'Preserves length', 'hard'],
            ])
        );

        $g['Mathematics|Determinant Properties, Minors, Cofactors & Inverse of Matrix'] = G::mix(
            function () {
                $a = G::r(2, 8);
                $b = G::r(1, 6);
                $c = G::r(1, 6);
                $d = G::r(2, 8);
                $det = $a * $d - $b * $c;

                return G::num("Find the determinant of [[{$a}, {$b}], [{$c}, {$d}]]:", $det, [$a * $d + $b * $c, $b * $c - $a * $d, $a + $d], '', "det = ({$a})({$d}) − ({$b})({$c}) = {$det}.", 'easy');
            },
            function () {
                $n = G::pick([2, 3]);
                $k = G::r(2, 5);
                $detA = G::r(2, 6);

                return G::num("If A is a {$n}×{$n} matrix with |A| = {$detA}, find |{$k}A|:", ($k ** $n) * $detA, [$k * $detA, ($k ** 2) * $detA + 1, $detA], '', "|kA| = kⁿ|A| = {$k}^{$n} × {$detA} = ".(($k ** $n) * $detA).'.', 'medium');
            },
            function () {
                $det = G::r(2, 9);
                $n = G::pick([3, 4]);

                return G::num("If A is a {$n}×{$n} matrix with |A| = {$det}, find |adj(A)|:", $det ** ($n - 1), [$det ** $n, $det, $n * $det], '', "|adj(A)| = |A|ⁿ⁻¹ = {$det}^".($n - 1).' = '.($det ** ($n - 1)).'.', 'hard');
            },
        );

        $g['Mathematics|Matrices & Determinants: System of Linear Equations (Cramers Rule)'] = G::mix(
            $g['Mathematics|Determinant Properties, Minors, Cofactors & Inverse of Matrix'],
            G::conceptBank("Cramer's Rule & Systems", [
                ['Unique Solution by Cramer’s Rule', 'Δ ≠ 0, giving x = Δ₁/Δ, y = Δ₂/Δ, z = Δ₃/Δ', 'Consistent & independent', 'easy'],
                ['No Solution (Inconsistent)', 'Δ = 0 and at least one of Δ₁, Δ₂, Δ₃ is non-zero', 'Parallel planes/lines', 'medium'],
                ['Non-trivial Homogeneous Solution', 'AX = 0 has non-zero solutions iff |A| = 0', 'Infinite solutions', 'hard'],
            ])
        );

        $g['Mathematics|Eigenvalues & Cayley-Hamilton Theorem in Matrices'] = G::mix(
            function () {
                $l1 = G::r(1, 7);
                $l2 = G::r(2, 8);

                return G::num("A 2×2 matrix has eigenvalues {$l1} and {$l2}. What is its determinant?", $l1 * $l2, [$l1 + $l2, $l1 - $l2, ($l1 + $l2) * 2], '', "Determinant equals the product of eigenvalues = {$l1} × {$l2} = ".($l1 * $l2).'.', 'medium');
            },
            function () {
                $l1 = G::r(1, 9);
                $l2 = G::r(1, 9);

                return G::num("A 2×2 matrix has eigenvalues {$l1} and {$l2}. What is its trace?", $l1 + $l2, [$l1 * $l2, abs($l1 - $l2), 2 * $l1], '', "Trace equals the sum of eigenvalues = {$l1} + {$l2} = ".($l1 + $l2).'.', 'easy');
            },
            G::conceptBank('Eigenvalues & Cayley-Hamilton', [
                ['Cayley-Hamilton Theorem', 'Every square matrix satisfies its own characteristic equation |A − λI| = 0', 'Used to find A⁻¹ and Aⁿ', 'medium'],
                ['Eigenvalues of A²', 'λ² for each eigenvalue λ of A', 'Same eigenvectors', 'medium'],
                ['Eigenvalues of A⁻¹', '1/λ for each non-zero eigenvalue λ of A', 'Requires |A| ≠ 0', 'hard'],
                ['Singular Matrix Eigenvalue', 'At least one eigenvalue is 0', 'Since product = |A| = 0', 'hard'],
            ])
        );

        $g['Mathematics|Limits of Algebraic & Trigonometric Functions'] = G::mix(
            function () {
                $a = G::r(2, 9);
                $b = G::r(2, 9);

                return G::q("Evaluate lim(x→0) sin({$a}x) / ({$b}x):", G::frac($a, $b), [G::frac($b, $a), '1', '0'], "Use lim(θ→0) sin(θ)/θ = 1 ⇒ {$a}/{$b}.", 'easy');
            },
            function () {
                $a = G::r(2, 9);
                $n = G::r(2, 5);

                return G::num("Evaluate lim(x→{$a}) (x".G::sup($n)." − {$a}".G::sup($n).") / (x − {$a}):", $n * ($a ** ($n - 1)), [$a ** $n, $n * $a, ($a ** ($n - 1))], '', "Standard limit n·aⁿ⁻¹ = {$n} × {$a}^".($n - 1).' = '.($n * ($a ** ($n - 1))).'.', 'medium');
            },
            function () {
                $a = G::r(2, 8);
                $b = G::r(2, 8);

                return G::q("Evaluate lim(x→0) tan({$a}x) / sin({$b}x):", G::frac($a, $b), [G::frac($b, $a), '1', '0'], "Divide numerator and denominator by x: {$a}/{$b}.", 'hard');
            },
        );

        $g['Mathematics|First Principle of Differentiation'] = G::mix(
            function () {
                $n = G::r(2, 25);
                $a = G::r(1, 9);
                $prefix = $a === 1 ? '' : (string) $a;

                return G::q("Using first principles, find d/dx ({$prefix}x".G::sup($n).'):', ($a * $n).'x'.G::sup($n - 1), [$prefix.'x'.G::sup($n - 1), ($a * $n).'x'.G::sup($n), ($n - 1).'x'.G::sup($n)], "d/dx({$prefix}xⁿ) = {$a}·{$n}x^{$n}⁻¹ = ".($a * $n).'x'.G::sup($n - 1).'.', 'easy');
            },
            G::conceptBank('First Principle Derivatives', [
                ['Definition of f′(x)', 'lim(h→0) [f(x + h) − f(x)] / h', 'Instantaneous rate of change', 'easy'],
                ['d/dx (sin x)', 'cos x', 'From sin(x+h) − sin x limit', 'easy'],
                ['d/dx (cos x)', '−sin x', 'Negative sine', 'easy'],
                ['d/dx (tan x)', 'sec²x', 'Valid where cos x ≠ 0', 'medium'],
                ['d/dx (eˣ)', 'eˣ', 'Since lim(h→0)(eʰ−1)/h = 1', 'easy'],
                ['d/dx (ln x)', '1/x (for x > 0)', 'Since lim(h→0) ln(1+u)/u = 1', 'medium'],
            ])
        );

        $g['Mathematics|Continuity & Differentiability Theorems'] = G::mix(
            G::conceptBank('Continuity & Differentiability', [
                ['Continuity at x = a', 'lim(x→a⁻) f(x) = lim(x→a⁺) f(x) = f(a)', 'Left limit = Right limit = Value', 'easy'],
                ['Differentiability Implies Continuity', 'Every differentiable function is continuous, though the converse can fail', 'Example: |x| at x = 0', 'easy'],
                ['|x − a| at x = a', 'Continuous everywhere, but NOT differentiable at x = a', 'Sharp corner at x = a', 'medium'],
                ['Chain Rule', 'd/dx [f(g(x))] = f′(g(x)) · g′(x)', 'Derivative of composite function', 'easy'],
                ['Greatest Integer Function [x]', 'Discontinuous at every integer', 'Jump discontinuity at Z', 'medium'],
                ['Intermediate Value Theorem', 'A continuous function on [a,b] takes every value between f(a) and f(b)', 'Root existence if f(a)f(b) < 0', 'hard'],
            ]),
            function () {
                $a = G::r(1, 10);
                $b = G::r(2, 12);
                $k = G::r(2, 12);

                return G::num("If f(x) = kx + {$b} for x ≤ {$a}, and ".($k * $a + $b + 3)." − 3 for x > {$a} is continuous at x = {$a}, find k:", $k, [$k + 1, $k - 1, $b], '', "LHL = RHL ⇒ k({$a}) + {$b} = ".($k * $a + $b)." ⇒ k = {$k}.", 'medium');
            },
            function () {
                $c = G::r(2, 25);

                return G::num("At what value of x is f(x) = |x − {$c}| continuous but NOT differentiable?", $c, [-$c, 0, $c + 1], '', "|x − {$c}| has a sharp corner at x = {$c}.", 'easy');
            }
        );

        $g['Mathematics|Limits, Continuity & Differentiability'] = G::mix(
            $g['Mathematics|Limits of Algebraic & Trigonometric Functions'],
            $g['Mathematics|Continuity & Differentiability Theorems']
        );

        $g['Mathematics|Derivatives of Implicit, Inverse Trig & Parametric Functions'] = G::mix(
            function () {
                $r = G::r(2, 20);

                return G::q('For x² + y² = '.($r * $r).', find dy/dx:', '−x/y', ['x/y', '−y/x', "{$r}/y"], 'Differentiate implicitly: 2x + 2y(dy/dx) = 0 ⇒ dy/dx = −x/y.', 'easy');
            },
            function () {
                $a = G::r(2, 12);
                $t = G::r(1, 10);

                return G::q("If x = {$a}t² and y = ".(2 * $a)."t, find dy/dx at t = {$t}:", "1/{$t}", ["{$t}", "−1/{$t}", "{$a}/{$t}"], 'dy/dx = (dy/dt)/(dx/dt) = '.(2 * $a).'/('.(2 * $a)."t) = 1/t = 1/{$t}.", 'medium');
            },
            G::conceptBank('Inverse Trig & Parametric Derivatives', [
                ['d/dx (sin⁻¹ x)', '1 / √(1 − x²) for |x| < 1', 'Positive square root', 'easy'],
                ['d/dx (cos⁻¹ x)', '−1 / √(1 − x²) for |x| < 1', 'Negative of sin⁻¹ derivative', 'easy'],
                ['d/dx (tan⁻¹ x)', '1 / (1 + x²)', 'Defined for all real x', 'easy'],
                ['Parametric dy/dx', '(dy/dt) / (dx/dt), provided dx/dt ≠ 0', 'Chain rule in parameter t', 'medium'],
                ['Second Derivative Parametric', '[d/dt(dy/dx)] / (dx/dt)', 'Divide by dx/dt again!', 'hard'],
                ['Logarithmic Differentiation', 'Take ln on both sides for functions of the form [u(x)]^v(x)', 'Example: xˣ → xˣ(1 + ln x)', 'medium'],
            ])
        );

        $g['Mathematics|Applications of Derivatives: Tangents, Monotonicity & Maxima/Minima'] = G::mix(
            function () {
                $a = G::r(1, 5);
                $b = G::r(2, 12);

                return G::num("At what value of x does f(x) = {$a}x² − ".(2 * $a * $b).'x + 5 attain its minimum?', $b, [-$b, 2 * $b, $a], '', 'f′(x) = '.(2 * $a).'x − '.(2 * $a * $b)." = 0 ⇒ x = {$b} (f″ > 0).", 'medium');
            },
            function () {
                $a = G::r(1, 4);
                $x0 = G::r(1, 5);

                return G::num("Find the slope of the tangent to y = {$a}x³ at x = {$x0}:", 3 * $a * $x0 * $x0, [$a * ($x0 ** 3), 6 * $a * $x0, $x0 * $x0], '', 'dy/dx = '.(3 * $a).'x² = '.(3 * $a * $x0 * $x0)." at x = {$x0}.", 'easy');
            },
            G::conceptBank('Applications of Derivatives', [
                ['Strictly Increasing Function', 'f′(x) > 0 on an open interval (a, b)', 'Positive slope', 'easy'],
                ['Normal Slope', '−1 / (dy/dx) at the point of contact', 'Perpendicular to tangent', 'easy'],
                ['Second Derivative Test for Local Maximum', 'f′(c) = 0 and f″(c) < 0', 'Concave downward at c', 'medium'],
                ['Point of Inflection', 'Point where concavity changes (f″ changes sign)', 'Neither local max nor min', 'hard'],
            ])
        );

        $g['Mathematics|Applications of Derivatives: Tangents, Normals & Maxima-Minima'] = $g['Mathematics|Applications of Derivatives: Tangents, Monotonicity & Maxima/Minima'];

        $g['Mathematics|Rolles Theorem, LMVT & Cauchy Mean Value Theorem'] = G::mix(
            function () {
                $a = G::r(0, 18);
                $b = $a + G::r(1, 10) * 2;
                $c = intdiv($a + $b, 2);

                return G::num("For f(x) = (x − {$a})(x − {$b}) on [{$a}, {$b}], Rolle's theorem guarantees f′(c) = 0 at c =", $c, [$a, $b, $c + 1], '', "f(x) is symmetric around its midpoint c = ({$a}+{$b})/2 = {$c}.", 'medium');
            },
            function () {
                $a = G::r(1, 15);
                $b = $a + G::r(1, 8) * 2;
                $c = intdiv($a + $b, 2);

                return G::num("By Lagrange's MVT for f(x) = x² on [{$a}, {$b}], find c where f′(c) = [f(b)−f(a)]/(b−a):", $c, [$a, $b, $c + 2], '', "2c = ({$b}²−{$a}²)/({$b}−{$a}) = {$a}+{$b} ⇒ c = {$c}.", 'hard');
            },
            G::conceptBank('Mean Value Theorems', [
                ["Rolle's Theorem Hypotheses", 'f continuous on [a,b], differentiable on (a,b), and f(a) = f(b)', 'Conclusion: f′(c) = 0', 'easy'],
                ["Lagrange's Mean Value Theorem (LMVT)", 'f′(c) = [f(b) − f(a)] / (b − a) for some c ∈ (a, b)', 'Tangent parallel to secant chord', 'easy'],
                ["Cauchy's Mean Value Theorem", '[f(b) − f(a)] / [g(b) − g(a)] = f′(c) / g′(c)', 'Parametric version of MVT', 'hard'],
                ['Constant Function Corollary', 'If f′(x) = 0 for all x ∈ (a, b), then f is constant on (a, b)', 'Consequence of LMVT', 'medium'],
            ])
        );

        $g['Mathematics|Multivariable Functions & Partial Differentiation Basics'] = G::mix(
            function () {
                $a = G::r(2, 7);
                $b = G::r(2, 7);

                return G::q("For f(x, y) = {$a}x²y + {$b}y³, find ∂f/∂x:", (2 * $a).'xy', ["{$a}x² + ".(3 * $b).'y²', (2 * $a)."x + {$b}y³", "{$a}y"], 'Treat y as a constant while differentiating with respect to x.', 'easy');
            },
            function () {
                $a = G::r(2, 7);
                $b = G::r(2, 7);

                return G::q("For f(x, y) = {$a}x² + {$b}xy², find ∂f/∂y:", (2 * $b).'xy', [(2 * $a)."x + {$b}y²", "{$b}x", (2 * $b).'y'], "Treat x as constant: ∂/∂y({$a}x² + {$b}xy²) = ".(2 * $b).'xy.', 'easy');
            },
            G::conceptBank('Multivariable Calculus', [
                ["Euler's Theorem for Homogeneous Functions", 'x(∂f/∂x) + y(∂f/∂y) = n·f for degree n', 'Homogeneous degree n', 'medium'],
                ['Clairaut’s Theorem (Mixed Partials)', '∂²f/∂x∂y = ∂²f/∂y∂x when second partials are continuous', 'Order of differentiation swaps', 'medium'],
                ['Total Differential df', 'df = (∂f/∂x)dx + (∂f/∂y)dy', 'Linear approximation in 2D', 'hard'],
                ['Gradient Vector ∇f', '(∂f/∂x)i + (∂f/∂y)j + (∂f/∂z)k', 'Points in steepest ascent direction', 'hard'],
            ])
        );

        $g['Mathematics|Indefinite & Definite Integrals Properties'] = G::mix(
            function () {
                $n = G::r(2, 25);
                $a = G::r(1, 6);
                $pre = $a === 1 ? '' : (string) $a;

                return G::q("Evaluate ∫ {$pre}x".G::sup($n).' dx:', G::frac($a, $n + 1).'x'.G::sup($n + 1).' + C', ["{$n}x".G::sup($n - 1).' + C', "{$pre}x".G::sup($n + 1).' + C', "{$pre}x".G::sup($n)."/{$n} + C"], "Power rule: ∫{$pre}xⁿdx = {$a}xⁿ⁺¹/(n+1) + C.", 'easy');
            },
            function () {
                $a = G::r(1, 25);
                $n = G::pick([3, 5, 7, 9]);

                return G::num("Evaluate ∫₋{$a}^{$a} x".G::sup($n).' dx:', 0, [2 * ($a ** ($n + 1)), $a ** $n, 1], '', 'x'.G::sup($n)." is an odd function on symmetric interval [−{$a}, {$a}], so the integral is 0.", 'medium');
            },
            G::conceptBank('Definite Integral Properties', [
                ['King Property', '∫₀ᵃ f(x) dx = ∫₀ᵃ f(a − x) dx', 'Most common JEE definite integral property', 'medium'],
                ['Odd Function on [−a, a]', '∫₋ₐᵃ f(x) dx = 0 whenever f(−x) = −f(x)', 'Areas cancel out', 'easy'],
                ['Even Function on [−a, a]', '∫₋ₐᵃ f(x) dx = 2 ∫₀ᵃ f(x) dx whenever f(−x) = f(x)', 'Symmetric halves double', 'easy'],
                ['Integration by Parts (ILATE)', '∫ u v dx = u∫v dx − ∫(u′∫v dx)dx', 'Choose u by ILATE order', 'medium'],
            ])
        );

        $g['Mathematics|Integration as Limit of Sum & Leibniz Integral Rule'] = G::mix(
            function () {
                $k = G::r(2, 25);

                return G::q("Evaluate d/dx ∫₀ˣ sin({$k}t) dt using Leibniz rule:", "sin({$k}x)", ["−cos({$k}x)", "{$k} cos({$k}x)", "sin({$k}x)/{$k}"], 'By Fundamental Theorem / Leibniz rule, derivative of ∫₀ˣ f(t)dt is f(x).', 'easy');
            },
            function () {
                $a = G::r(2, 12);
                $n = G::r(2, 8);

                return G::q("Evaluate d/dx ∫₀^{$a}ˣ t".G::sup($n).' dt using Leibniz rule:', $a."·({$a}x)".G::sup($n), ["({$a}x)".G::sup($n), 'x'.G::sup($n), ($n * $a).'x'.G::sup($n - 1)], "Apply Leibniz rule: f({$a}x)·d/dx({$a}x) = {$a}({$a}x)".G::sup($n).'.', 'hard');
            },
            function () {
                $n = G::r(2, 20);

                return G::q('lim(n→∞) (1/n) Σ(r=1..n) (r/n)'.G::sup($n).' represents which definite integral?', '∫₀¹ x'.G::sup($n).' dx = 1/'.($n + 1), ['∫₀¹ x'.G::sup($n - 1).' dx', "1/{$n}", '∫₁² x'.G::sup($n).' dx'], 'Replace r/n → x and 1/n → dx over [0, 1].', 'medium');
            },
            G::conceptBank('Leibniz Rule & Riemann Sums', [
                ['General Leibniz Rule', 'd/dx ∫_{g(x)}^{h(x)} f(t)dt = f(h(x))h′(x) − f(g(x))g′(x)', 'Differentiating under variable limits', 'hard'],
                ['Riemann Sum Step', 'Δx = (b − a)/n and xᵣ = a + rΔx', 'Converts sum to ∫ₐᵇ f(x)dx', 'medium'],
            ])
        );

        $g['Mathematics|Differential Equations & Area Under Curves'] = G::mix(
            function () {
                $a = G::r(1, 25);

                return G::q("Find the order and degree of (d²y/dx²)³ + {$a}(dy/dx)⁴ + y = 0:", 'Order 2, Degree 3', ['Order 3, Degree 2', 'Order 2, Degree 4', 'Order 1, Degree 4'], 'Highest derivative is d²y/dx² (order 2), raised to power 3 (degree 3).', 'easy');
            },
            function () {
                $a = G::r(1, 20);

                return G::q("Find the area bounded by y = x², the x-axis, and x = 0 to x = {$a}:", G::frac($a ** 3, 3), [G::frac($a ** 2, 2), (string) ($a ** 3), G::frac($a ** 3, 2)], "∫₀^{$a} x² dx = [{$a}³/3] = ".G::frac($a ** 3, 3).'.', 'medium');
            },
            function () {
                $a = G::r(2, 25);

                return G::num('Find the area of the circle x² + y² = '.($a * $a).' (in units of π, give coeff):', $a * $a, [2 * $a, $a, 4 * $a * $a], 'π', 'Area = πr² = '.($a * $a).'π.', 'easy');
            },
        );

        $g['Mathematics|Differential Equations: Variable Separable, Homogeneous & Linear (IF)'] = G::mix(
            $g['Mathematics|Differential Equations & Area Under Curves'],
            G::conceptBank('Solving First-Order ODEs', [
                ['Integrating Factor of dy/dx + P(x)y = Q(x)', 'IF = e^(∫ P(x) dx)', 'Solution: y·(IF) = ∫ Q·(IF) dx + C', 'easy'],
                ['Homogeneous Differential Equation', 'dy/dx = f(y/x); solve by substituting y = vx', 'dy/dx = v + x(dv/dx)', 'medium'],
                ['Variable Separable Form', 'dy/dx = g(x)h(y) ⇒ ∫ dy/h(y) = ∫ g(x) dx', 'Separate x and y terms', 'easy'],
                ['General Solution Arbitrariness', 'Number of arbitrary constants equals the order of the ODE', 'First-order ODE has 1 constant', 'medium'],
            ])
        );

        $g['Mathematics|Orthogonal Trajectories & Higher Order Differential Equations'] = G::mix(
            G::conceptBank('Orthogonal Trajectories & Higher ODEs', [
                ['Rule for Orthogonal Trajectories (Cartesian)', 'Eliminate parameter, then replace dy/dx with −dx/dy', 'Perpendicular slopes m₁m₂ = −1', 'easy'],
                ['Orthogonal Trajectories of Circles x²+y²=c²', 'Straight lines y = mx passing through origin', 'Radii are perpendicular to circles', 'medium'],
                ['Orthogonal Trajectories of y = mx', 'Concentric circles x² + y² = r²', 'Circles are perpendicular to radial lines', 'medium'],
                ['Auxiliary Equation for ay″ + by′ + cy = 0', 'am² + bm + c = 0', 'Roots give complementary function', 'easy'],
                ['CF for Complex Roots α ± iβ', 'e^(αx)(C₁ cos βx + C₂ sin βx)', 'Oscillatory solutions', 'hard'],
                ['CF for Repeated Real Roots m, m', '(C₁ + C₂x)e^(mx)', 'Multiply second term by x', 'medium'],
            ]),
            function () {
                $r1 = G::r(1, 12);
                $r2 = $r1 + G::r(1, 10);

                return G::q('The characteristic equation of y″ − '.($r1 + $r2).'y′ + '.($r1 * $r2).'y = 0 has roots:', "{$r1} and {$r2}", ["−{$r1} and −{$r2}", "{$r1} and −{$r2}", ($r1 + $r2).' and '.($r1 * $r2)], 'm² − '.($r1 + $r2).'m + '.($r1 * $r2)." = (m − {$r1})(m − {$r2}) = 0.", 'medium');
            }
        );

        $g['Mathematics|Vector Algebra (Dot, Cross & Scalar Triple Products)'] = G::mix(
            function () {
                $a1 = G::r(1, 5);
                $a2 = G::r(1, 5);
                $b1 = G::r(1, 5);
                $b2 = G::r(1, 5);
                $dot = $a1 * $b1 + $a2 * $b2;

                return G::num("Find the dot product a · b for a = {$a1}i + {$a2}j and b = {$b1}i + {$b2}j:", $dot, [$a1 * $b2 - $a2 * $b1, $a1 + $b1, $dot + 2], '', "a · b = ({$a1})({$b1}) + ({$a2})({$b2}) = {$dot}.", 'easy');
            },
            function () {
                $k = G::r(2, 9);

                return G::q('If a · b = 0 for non-zero vectors a and b, the angle between them is:', '90°', ['0°', '45°', '180°'], 'cos θ = 0 ⇒ θ = 90° (orthogonal).', 'easy');
            },
            G::conceptBank('Dot, Cross & Scalar Triple Product', [
                ['a × a', '0 (Zero vector)', 'Since sin 0° = 0', 'easy'],
                ['|a × b|', '|a||b| sin θ (Area of parallelogram with sides a, b)', 'Triangle area = ½|a × b|', 'medium'],
                ['Scalar Triple Product [a b c]', 'a · (b × c) = Volume of parallelepiped', 'Zero if vectors are coplanar', 'hard'],
                ['Projection of a on b', '(a · b) / |b|', 'Scalar projection', 'medium'],
            ])
        );

        $g['Mathematics|Dot & Cross Product of Vectors, Projection & Area'] = $g['Mathematics|Vector Algebra (Dot, Cross & Scalar Triple Products)'];

        $g['Mathematics|Three Dimensional Geometry: Direction Ratios & Shortest Distance'] = G::mix(
            function () {
                $x1 = G::r(1, 4);
                $y1 = G::r(1, 4);
                $z1 = G::r(1, 4);

                return G::q("The direction ratios of the line joining (0, 0, 0) and ({$x1}, {$y1}, {$z1}) are:", "⟨{$x1}, {$y1}, {$z1}⟩", ["⟨{$y1}, {$x1}, {$z1}⟩", '⟨1, 1, 1⟩', "⟨−{$x1}, {$y1}, 0⟩"], 'Direction ratios = (x₂−x₁, y₂−y₁, z₂−z₁).', 'easy');
            },
            G::conceptBank('3D Geometry & Lines', [
                ['Direction Cosines Identity', 'l² + m² + n² = 1', 'Unit direction vector', 'easy'],
                ['Direction Cosines of x-axis', '(1, 0, 0)', 'Angles 0°, 90°, 90°', 'easy'],
                ['Shortest Distance Between Skew Lines', '|(a₂ − a₁) · (b₁ × b₂)| / |b₁ × b₂|', 'Zero if lines intersect', 'hard'],
                ['Distance from (x₀,y₀,z₀) to ax+by+cz+d=0', '|ax₀ + by₀ + cz₀ + d| / √(a² + b² + c²)', '3D point-to-plane distance', 'medium'],
                ['Angle Between Two Planes', 'cos θ = |n₁ · n₂| / (|n₁||n₂|)', 'Angle between their normals', 'medium'],
            ])
        );

        $g['Mathematics|Direction Cosines, Shortest Distance between Skew Lines & Plane Equations'] = $g['Mathematics|Three Dimensional Geometry: Direction Ratios & Shortest Distance'];
        $g['Mathematics|Intersection of Planes, Coplanar Lines & Skew Distance in 3D'] = $g['Mathematics|Three Dimensional Geometry: Direction Ratios & Shortest Distance'];

        $g['Mathematics|Axiomatic Probability, Addition Rule & Independent Events'] = G::mix(
            function () {
                $pa = G::r(2, 5) / 10;
                $pb = G::r(2, 5) / 10;
                $pab = G::r(1, 2) / 10;
                $u = round($pa + $pb - $pab, 2);

                return G::num("Given P(A) = {$pa}, P(B) = {$pb}, and P(A ∩ B) = {$pab}, find P(A ∪ B):", $u, [round($pa + $pb, 2), round($pa * $pb, 2), round($pa + $pb + $pab, 2)], '', "P(A ∪ B) = P(A) + P(B) − P(A ∩ B) = {$u}.", 'easy');
            },
            function () {
                $pa = G::r(2, 8) / 10;
                $pb = G::r(2, 8) / 10;

                return G::num("A and B are independent events with P(A) = {$pa} and P(B) = {$pb}. Find P(A ∩ B):", round($pa * $pb, 2), [round($pa + $pb, 2), round(abs($pa - $pb), 2), 1.0], '', 'For independent events, P(A ∩ B) = P(A) × P(B) = '.G::f($pa * $pb).'.', 'medium');
            },
            G::conceptBank('Probability Axioms', [
                ['Mutually Exclusive Events', 'P(A ∩ B) = 0, so P(A ∪ B) = P(A) + P(B)', 'Cannot happen together', 'easy'],
                ['Axiom of Certainty', 'P(S) = 1 and 0 ≤ P(E) ≤ 1 for all events E', 'Sample space probability is 1', 'easy'],
            ])
        );

        $g['Mathematics|Conditional Probability & Multiplication Theorem'] = G::mix(
            function () {
                $pab = G::r(1, 4) / 10;
                $pb = G::r(5, 8) / 10;
                $cond = round($pab / $pb, 2);

                return G::num("If P(A ∩ B) = {$pab} and P(B) = {$pb}, find P(A | B):", $cond, [round($pb / $pab, 2), round($pab * $pb, 2), round($pab + $pb, 2)], '', "P(A|B) = P(A ∩ B)/P(B) = {$pab}/{$pb} = ".G::f($cond).'.', 'easy');
            },
            $g['Mathematics|Axiomatic Probability, Addition Rule & Independent Events']
        );

        $g['Mathematics|Total Probability Theorem & Bayes Theorem'] = G::mix(
            $g['Mathematics|Conditional Probability & Multiplication Theorem'],
            G::conceptBank("Bayes' Theorem & Partitions", [
                ['Total Probability Law', 'P(A) = Σ P(Eᵢ) P(A | Eᵢ) over a partition {Eᵢ}', 'Sums weighted conditional probabilities', 'medium'],
                ["Bayes' Theorem Formula", 'P(Eₖ | A) = P(Eₖ)P(A|Eₖ) / Σ P(Eᵢ)P(A|Eᵢ)', 'Updates prior to posterior probability', 'hard'],
                ['Mutually Exclusive & Exhaustive Partition', 'Eᵢ ∩ Eⱼ = ∅ for i ≠ j and ⋃ Eᵢ = S', 'Required for Bayes theorem', 'easy'],
            ])
        );

        $g['Mathematics|Bayes Theorem with Multiple Hypotheses & Random Variables'] = $g['Mathematics|Total Probability Theorem & Bayes Theorem'];

        $g['Mathematics|Random Variables, Probability Distribution & Mean/Variance'] = G::mix(
            function () {
                $n = G::r(4, 20);
                $p = G::pick([0.2, 0.25, 0.4, 0.5]);

                return G::num("In a Binomial distribution B(n = {$n}, p = {$p}), find the mean:", $n * $p, [$n * $p * (1 - $p), $n, $p], '', "Mean μ = np = {$n} × {$p} = ".G::f($n * $p).'.', 'easy');
            },
            function () {
                $n = G::r(4, 20);
                $p = G::pick([0.2, 0.5]);
                $var = round($n * $p * (1 - $p), 2);

                return G::num("In a Binomial distribution B(n = {$n}, p = {$p}), find the variance:", $var, [round($n * $p, 2), round(sqrt($var), 2), $n], '', "Variance σ² = np(1−p) = {$var}.", 'medium');
            },
            function () {
                $k = G::r(2, 6);

                return G::q('A discrete random variable takes probabilities k, 2k, 3k. Find k:', '1/6', ['1/3', '1/2', '6'], 'Sum of probabilities = 1 ⇒ 6k = 1 ⇒ k = 1/6.', 'easy');
            },
        );

        $g['Mathematics|Mean Deviation, Variance & Standard Deviation of Grouped Data'] = G::mix(
            function () {
                $var = G::pick([4, 9, 16, 25, 36, 49, 64, 81]);

                return G::num("If the variance of a data set is {$var}, find its standard deviation:", (int) sqrt($var), [$var * $var, $var, $var / 2], '', "SD σ = √(Variance) = √{$var} = ".((int) sqrt($var)).'.', 'easy');
            },
            function () {
                $sd = G::r(3, 12);
                $k = G::r(2, 5);

                return G::num("If every observation with SD = {$sd} is multiplied by {$k}, what is the new SD?", $sd * $k, [$sd, $sd + $k, $sd * $k * $k], '', "Multiplying data by k multiplies SD by |k|: {$sd} × {$k} = ".($sd * $k).'.', 'medium');
            },
            function () {
                $sd = G::r(3, 15);
                $c = G::r(5, 25);

                return G::num("If {$c} is added to every observation in a dataset with SD = {$sd}, what is the new SD?", $sd, [$sd + $c, $sd * $c, 0], '', "Standard deviation is independent of change of origin, so it stays {$sd}.", 'hard');
            },
        );

        $g['Mathematics|Linear Programming: Feasible Region & Corner Point Method'] = G::mix(
            function () {
                $a = G::r(2, 7);
                $b = G::r(2, 7);
                $p1 = G::r(1, 5);
                $p2 = G::r(1, 5);

                return G::num("Maximize Z = {$a}x + {$b}y at the corner point ({$p1}, {$p2}):", $a * $p1 + $b * $p2, [$a * $p2 + $b * $p1, $a + $b, $p1 + $p2], '', "Z = {$a}({$p1}) + {$b}({$p2}) = ".($a * $p1 + $b * $p2).'.', 'easy');
            },
            G::conceptBank('Linear Programming (LPP)', [
                ['Fundamental Theorem of LPP', 'Optimal value of a linear objective function on a bounded feasible region always occurs at a corner point (vertex)', 'Check vertices only', 'easy'],
                ['Feasible Region', 'The common region satisfying all linear constraints including x ≥ 0, y ≥ 0', 'Intersection of half-planes', 'easy'],
                ['Objective Function', 'The linear expression Z = ax + by to be maximized or minimized', 'Linear in x and y', 'easy'],
                ['Unbounded Feasible Region Check', 'If Z > M (for max) has no point in common with the feasible region, M is the true maximum', 'Half-plane test required', 'hard'],
            ])
        );

        $g['Mathematics|Algebra, Matrices & Binomial Quick Drills'] = G::mix(
            $g['Mathematics|Matrix Multiplication, Transpose & Invertible Matrices'],
            $g['Mathematics|Binomial Theorem for Positive Integral Index']
        );
        $g['Mathematics|Calculus: Limits, Derivatives & Integrals Short Methods'] = G::mix(
            $g['Mathematics|Limits of Algebraic & Trigonometric Functions'],
            $g['Mathematics|Indefinite & Definite Integrals Properties']
        );
        $g['Mathematics|Coordinate Geometry & Conic Sections Formulae'] = G::mix(
            $g['Mathematics|Straight Lines, Slope, Angle between Lines & Distance from a Point'],
            $g['Mathematics|Conic Sections: Circles, Parabolas, Ellipses & Hyperbolas']
        );

        return $g;
    }
}
