<?php

namespace Database\Seeders\TopUp;

use Database\Seeders\TopUp\GenHelper as G;

/** Generators for all 70 missing Physics subtopics (Class 11, 12, NEET, JEE, BITSAT). */
final class PhysicsGenerators
{
    /** @return array<string, callable(int): ?array> */
    public static function all(): array
    {
        $g = [];

        // Core reusable Physics generators
        $kinematics1D2D = G::mix(
            function () {
                $u = G::r(2, 20);
                $a = G::r(2, 8);
                $t = G::r(2, 10);

                return G::num("A body starts with velocity {$u} m/s and accelerates uniformly at {$a} m/s² for {$t} s. Find its final velocity:", $u + $a * $t, [$u + $a, $u * $t, $a * $t], ' m/s', "v = u + at = {$u} + {$a}×{$t} = ".($u + $a * $t).' m/s.', 'easy');
            },
            function () {
                $u = G::r(2, 15);
                $a = G::r(2, 8);
                $t = G::r(2, 8);
                $s = $u * $t + 0.5 * $a * $t * $t;

                return G::num("A car starts at {$u} m/s with acceleration {$a} m/s². Distance covered in {$t} s is:", $s, [$u * $t, $a * $t * $t, $u + $a * $t], ' m', "s = ut + ½at² = {$u}({$t}) + ½({$a})({$t}²) = ".G::f($s).' m.', 'medium');
            },
            function () {
                $u = G::pick([10, 20, 30, 40, 50]);
                $h = ($u * $u) / 20;

                return G::num("A ball is thrown vertically upwards at {$u} m/s (g = 10 m/s²). Find the maximum height reached:", $h, [$u / 10, $u * 2, ($u * $u) / 10], ' m', "H = u²/(2g) = {$u}²/20 = ".G::f($h).' m.', 'medium');
            },
            function () {
                $u = G::pick([10, 20, 30, 40]);
                $r = ($u * $u) / 10;

                return G::num("A projectile is fired at {$u} m/s at 45° to the horizontal (g = 10 m/s²). Find its horizontal range:", $r, [$r / 2, $r * 2, $u], ' m', "R_max = u² sin(90°)/g = {$u}²/10 = {$r} m.", 'hard');
            },
        );

        $unitsDim = G::mix(
            G::conceptBank('Units & Dimensions', [
                ['Force', '[M¹ L¹ T⁻²]', 'Newton (kg·m/s²)', 'easy'],
                ['Energy / Work', '[M¹ L² T⁻²]', 'Joule (N·m)', 'easy'],
                ['Power', '[M¹ L² T⁻³]', 'Watt (J/s)', 'easy'],
                ['Pressure / Stress', '[M¹ L⁻¹ T⁻²]', 'Pascal (N/m²)', 'easy'],
                ['Momentum / Impulse', '[M¹ L¹ T⁻¹]', 'kg·m/s', 'easy'],
                ['Angular Momentum / Planck Constant h', '[M¹ L² T⁻¹]', 'J·s', 'medium'],
                ['Gravitational Constant G', '[M⁻¹ L³ T⁻²]', 'N·m²/kg²', 'medium'],
                ['Surface Tension', '[M¹ L⁰ T⁻²]', 'N/m', 'medium'],
                ['Coefficient of Viscosity η', '[M¹ L⁻¹ T⁻¹]', 'Pa·s', 'hard'],
                ['Electric Resistance R', '[M¹ L² T⁻³ A⁻²]', 'Ohm (V/A)', 'hard'],
                ['Capacitance C', '[M⁻¹ L⁻² T⁴ A²]', 'Farad (C/V)', 'hard'],
                ['Magnetic Field B', '[M¹ L⁰ T⁻² A⁻¹]', 'Tesla (N/(A·m))', 'hard'],
                ['Inductance L', '[M¹ L² T⁻² A⁻²]', 'Henry (Wb/A)', 'hard'],
                ['Permittivity ε₀', '[M⁻¹ L⁻³ T⁴ A²]', 'C²/(N·m²)', 'hard'],
                ['Frequency', '[M⁰ L⁰ T⁻¹]', 'Hertz (s⁻¹)', 'easy'],
                ['Torque', '[M¹ L² T⁻²]', 'Same dimensions as Work', 'medium'],
                ['Strain / Refractive Index', 'Dimensionless [M⁰ L⁰ T⁰]', 'Pure ratio', 'easy'],
                ['Spring Constant k', '[M¹ L⁰ T⁻²]', 'N/m', 'medium'],
            ]),
            function () {
                $v = G::r(2, 9);
                $n = G::r(2, 4);

                return G::num("If the percentage error in measuring radius r is {$v}%, what is the percentage error in volume (∝ r³)?", 3 * $v, [$v, 2 * $v, $v / 3], '%', "ΔV/V = 3(Δr/r) = 3 × {$v}% = ".(3 * $v).'%.', 'medium');
            },
            function () {
                $a = G::r(1, 4);
                $b = G::r(1, 4);

                return G::num("For Q = A²B, percentage errors in A and B are {$a}% and {$b}%. Maximum percentage error in Q is:", 2 * $a + $b, [$a + $b, $a + 2 * $b, 2 * $a * $b], '%', "Error = 2({$a}%) + {$b}% = ".(2 * $a + $b).'%.', 'hard');
            }
        );

        $newtonsCircular = G::mix(
            function () {
                $m = G::r(2, 20);
                $a = G::r(2, 12);

                return G::num("A mass of {$m} kg accelerates at {$a} m/s². Find the net force acting on it:", $m * $a, [$m + $a, $m / $a, $m * $a * 2], ' N', "F = ma = {$m} × {$a} = ".($m * $a).' N.', 'easy');
            },
            function () {
                $m = G::r(2, 10);
                $v = G::r(2, 12);
                $r = G::r(2, 8);
                $fc = ($m * $v * $v) / $r;

                return G::num("A {$m} kg stone moves in a circle of radius {$r} m at {$v} m/s. Find the centripetal force:", round($fc, 2), [round(($m * $v) / $r, 2), $m * $v, round($fc * 2, 2)], ' N', 'F_c = mv²/r = '.G::f($fc).' N.', 'medium');
            },
            function () {
                $mu = G::pick([0.2, 0.3, 0.4, 0.5]);
                $m = G::r(5, 25);
                $fMax = $mu * $m * 10;

                return G::num("A {$m} kg block rests on a rough floor with μ = {$mu} (g = 10 m/s²). Find the limiting friction force:", $fMax, [$m * 10, $fMax / 2, $mu * $m], ' N', "f_max = μN = {$mu} × {$m} × 10 = {$fMax} N.", 'hard');
            },
        );

        $workEnergy = G::mix(
            function () {
                $m = G::r(2, 15);
                $v = G::r(2, 12) * 2;

                return G::num("Find the kinetic energy of a {$m} kg body moving at {$v} m/s:", 0.5 * $m * $v * $v, [$m * $v * $v, $m * $v, 0.5 * $m * $v], ' J', "KE = ½mv² = ½ × {$m} × {$v}² = ".(0.5 * $m * $v * $v).' J.', 'easy');
            },
            function () {
                $k = G::r(100, 600);
                $x = G::pick([0.1, 0.2, 0.3, 0.4]);

                return G::num("A spring of constant k = {$k} N/m is compressed by {$x} m. Find the stored elastic potential energy:", round(0.5 * $k * $x * $x, 2), [round($k * $x * $x, 2), round($k * $x, 2), round(0.5 * $k * $x, 2)], ' J', 'U = ½kx² = '.G::f(0.5 * $k * $x * $x).' J.', 'medium');
            },
            function () {
                $m1 = G::r(2, 8);
                $v1 = G::r(3, 12);
                $m2 = G::r(2, 8);
                $vf = ($m1 * $v1) / ($m1 + $m2);

                return G::num("A {$m1} kg trolley at {$v1} m/s collides and sticks to a stationary {$m2} kg trolley. Find their common speed:", round($vf, 2), [round($v1 / 2, 2), $v1, round(($m1 * $v1) / $m2, 2)], ' m/s', "By momentum conservation: v = ({$m1}×{$v1})/({$m1}+{$m2}) = ".G::f($vf).' m/s.', 'hard');
            },
        );

        $rotational = G::mix(
            function () {
                $r = G::r(2, 10);
                $f = G::r(5, 30);

                return G::num("A perpendicular force of {$f} N acts at distance {$r} m from a pivot. Find the torque:", $r * $f, [$f / $r, $f + $r, 2 * $r * $f], ' N·m', "τ = r × F = {$r} × {$f} = ".($r * $f).' N·m.', 'easy');
            },
            function () {
                $m = G::r(2, 12);
                $r = G::r(2, 6);

                return G::num("Find the moment of inertia of a solid cylinder/disc of mass {$m} kg and radius {$r} m about its central axis:", 0.5 * $m * $r * $r, [$m * $r * $r, 0.4 * $m * $r * $r, $m * $r], ' kg·m²', 'I = ½MR² = '.G::f(0.5 * $m * $r * $r).' kg·m².', 'medium');
            },
            function () {
                $i1 = G::r(4, 12);
                $w1 = G::r(2, 10);
                $i2 = G::r(2, 6);
                $w2 = ($i1 * $w1) / $i2;

                return G::num("A rotating turntable has I₁ = {$i1} kg·m² at ω₁ = {$w1} rad/s. If I drops to {$i2} kg·m² with no external torque, find ω₂:", round($w2, 2), [$w1, round(($i2 * $w1) / $i1, 2), $i1 * $w1], ' rad/s', 'L = I₁ω₁ = I₂ω₂ ⇒ ω₂ = '.G::f($w2).' rad/s.', 'hard');
            },
        );

        $gravitation = G::mix(
            function () {
                $r = G::r(2, 25);

                return G::q("If the distance between two point masses is increased {$r} times, gravitational force becomes:", '1/'.($r * $r).' of original', ["1/{$r} of original", ($r * $r).' times', "{$r} times"], "F ∝ 1/r² ⇒ 1/{$r}² = 1/".($r * $r).'.', 'easy');
            },
            function () {
                $k = G::r(1, 15);
                $g0 = G::pick([9.8, 10]);

                return G::num("At height h = {$k}R above Earth's surface (where surface g = {$g0} m/s²), find g':", round($g0 / (($k + 1) ** 2), 2), [round($g0 / ($k + 1), 2), round($g0 / ($k * $k), 2), $g0], ' m/s²', "g' = g / (1 + h/R)² = {$g0} / ".(($k + 1) ** 2).' = '.G::f($g0 / (($k + 1) ** 2)).' m/s².', 'medium');
            },
            function () {
                $t1 = G::r(1, 10);
                $rRatio = G::pick([4, 9, 16, 25]);
                $t2 = $t1 * ($rRatio ** 1.5);

                return G::num("A satellite orbits at radius R with period {$t1} yr. Another orbits at {$rRatio}R. Find its period:", $t2, [$t1 * $rRatio, $t1 * ($rRatio ** 2), $t1 * sqrt($rRatio)], ' yr', "Kepler's 3rd law: T² ∝ r³ ⇒ T₂ = {$t1} × ({$rRatio})^(3/2) = {$t2} yr.", 'hard');
            },
        );

        $fluids = G::mix(
            function () {
                $rho = 1000;
                $h = G::r(2, 20);

                return G::num("Find the gauge pressure at depth {$h} m in water (ρ = 1000 kg/m³, g = 10 m/s²):", ($rho * 10 * $h) / 1000, [$h * 10, $h, $h * 100], ' kPa', "P = ρgh = 1000×10×{$h} = ".($h * 10).' kPa.', 'easy');
            },
            function () {
                $a1 = G::r(4, 16);
                $v1 = G::r(2, 8);
                $a2 = G::r(2, $a1 - 1);
                $v2 = ($a1 * $v1) / $a2;

                return G::num("Water flows at {$v1} m/s through a pipe of area {$a1} cm² which narrows to {$a2} cm². Find the new speed:", round($v2, 2), [round(($a2 * $v1) / $a1, 2), $v1, $a1 + $v1], ' m/s', 'Equation of continuity A₁v₁ = A₂v₂ ⇒ v₂ = '.G::f($v2).' m/s.', 'medium');
            },
            function () {
                $r = G::r(2, 6);

                return G::q("By Stokes' law, if the radius of a falling sphere doubles (same density), its terminal velocity becomes:", '4 times', ['2 times', '8 times', '1/2 times'], 'v_t ∝ r² ⇒ (2)² = 4 times.', 'hard');
            },
        );

        $electrostatics = G::mix(
            function () {
                $k = G::r(2, 5);

                return G::q('If the distance between two charges is halved, the Coulomb force between them becomes:', '4 times', ['2 times', '1/4 times', '1/2 times'], 'F ∝ 1/r² ⇒ 1/(1/2)² = 4 times.', 'easy');
            },
            function () {
                $c1 = G::r(2, 12);
                $c2 = G::r(2, 12);

                return G::num("Two capacitors {$c1} μF and {$c2} μF are connected in parallel. Find equivalent capacitance:", $c1 + $c2, [round(($c1 * $c2) / ($c1 + $c2), 2), abs($c1 - $c2), $c1 * $c2], ' μF', 'In parallel, C_eq = C₁ + C₂ = '.($c1 + $c2).' μF.', 'easy');
            },
            function () {
                $c = G::r(2, 12);
                $v = G::r(5, 20);

                return G::num("A {$c} μF capacitor is charged to {$v} V. Energy stored in it (in μJ) is:", 0.5 * $c * $v * $v, [$c * $v * $v, $c * $v, 0.5 * $c * $v], ' μJ', 'U = ½CV² = '.G::f(0.5 * $c * $v * $v).' μJ.', 'medium');
            },
            function () {
                $q = G::r(2, 16);

                return G::q("A point charge {$q} μC sits at the centre of a closed cube. Total electric flux through one face is:", "{$q}/(6ε₀) μN·m²/C", ["{$q}/ε₀", "6{$q}/ε₀", '0'], "By Gauss's law, total flux = q/ε₀, split equally across 6 faces.", 'hard');
            },
        );

        $circuits = G::mix(
            function () {
                $i = G::r(2, 12);
                $r = G::r(2, 15);

                return G::num("A current of {$i} A flows through a {$r} Ω resistor. Find the voltage across it:", $i * $r, [$i + $r, round($r / $i, 2), $i * $r * 2], ' V', "V = IR = {$i} × {$r} = ".($i * $r).' V.', 'easy');
            },
            function () {
                $r1 = G::pick([4, 6, 10, 12]);
                $r2 = $r1;

                return G::num("Two {$r1} Ω resistors are connected in parallel. Find the equivalent resistance:", $r1 / 2, [2 * $r1, $r1, $r1 * $r1], ' Ω', 'For two equal resistors in parallel, R_eq = R/2 = '.($r1 / 2).' Ω.', 'easy');
            },
            function () {
                $p = G::r(2, 8);
                $q = G::r(2, 8);
                $r = G::r(2, 8);
                $s = ($q * $r) / $p;

                return G::num("In a balanced Wheatstone bridge, P = {$p} Ω, Q = {$q} Ω, R = {$r} Ω. Find S:", round($s, 2), [round(($p * $r) / $q, 2), $p + $q, $r], ' Ω', 'P/Q = R/S ⇒ S = QR/P = '.G::f($s).' Ω.', 'medium');
            },
            function () {
                $r = G::r(2, 10) * 100;
                $c = G::r(2, 10);

                return G::num("Find the RC time constant τ for R = {$r} Ω and C = {$c} μF (give answer in ms):", ($r * $c) / 1000, [$r * $c, $r / $c, ($r + $c) / 100], ' ms', "τ = RC = {$r} × {$c}×10⁻⁶ s = ".G::f(($r * $c) / 1000).' ms.', 'hard');
            },
        );

        $magnetismEmi = G::mix(
            function () {
                $q = G::r(1, 5);
                $v = G::r(2, 8);
                $b = G::r(2, 6);

                return G::num("A charge {$q} C moves at {$v} m/s perpendicular to a {$b} T magnetic field. Find the magnetic force:", $q * $v * $b, [$q + $v + $b, 0, $q * $v], ' N', "F = qvB sin 90° = {$q}×{$v}×{$b} = ".($q * $v * $b).' N.', 'easy');
            },
            function () {
                $l = G::r(2, 10);
                $di = G::r(2, 8);
                $dt = G::pick([0.5, 1, 2]);
                $emf = $l * ($di / $dt);

                return G::num("Current in a {$l} H inductor changes by {$di} A in {$dt} s. Magnitude of induced EMF is:", $emf, [$l * $di * $dt, $di / $dt, $l + $di], ' V', '|ε| = L(dI/dt) = '.G::f($emf).' V.', 'medium');
            },
            function () {
                $r = G::r(3, 12);
                $z = G::pick([5, 10, 13, 15]);
                if ($r >= $z) {
                    $z = $r + 2;
                }

                return G::num("In a series LCR circuit, R = {$r} Ω and impedance Z = {$z} Ω. Find the power factor cos φ:", round($r / $z, 2), [round($z / $r, 2), 1.0, 0.0], '', "cos φ = R/Z = {$r}/{$z} = ".G::f($r / $z).'.', 'hard');
            },
        );

        $optics = G::mix(
            function () {
                $p1 = G::r(-6, 8) ?: 2;
                $p2 = G::r(-5, 8) ?: 3;

                return G::num("Two thin lenses of power {$p1} D and {$p2} D are placed in contact. Find the net power:", $p1 + $p2, [$p1 * $p2, abs($p1 - $p2), ($p1 + $p2) / 2], ' D', "P_net = P₁ + P₂ = {$p1} + ({$p2}) = ".($p1 + $p2).' D.', 'easy');
            },
            function () {
                $p = G::pick([-10, -8, -5, -4, -2, -1, 1, 2, 4, 5, 8, 10, 20]);
                $f = 100 / $p;

                return G::num("A lens has power {$p} D. Find its focal length in cm:", $f, [$p, 1 / $p, 2 * $f], ' cm', "f(cm) = 100/P = 100/({$p}) = {$f} cm.", 'easy');
            },
            function () {
                $d = G::r(1, 10);
                $lam = G::r(4, 8) * 100;

                return G::num("In YDSE with D = {$d} m, d = 1 mm, λ = {$lam} nm, find the fringe width β (in mm):", round(($lam * 1e-6 * $d) / 1e-3, 2), [round($lam / 100, 2), $d, round(2 * $lam * $d / 1000, 2)], ' mm', 'β = λD/d = '.G::f(($lam * $d) / 1000).' mm.', 'hard');
            },
        );

        $thermo = G::mix(
            function () {
                $t1 = G::pick([300, 400, 500, 600]);
                $t2 = G::pick([150, 200, 250]);
                if ($t2 >= $t1) {
                    $t2 = 150;
                }
                $eff = (1 - $t2 / $t1) * 100;

                return G::num("A Carnot engine works between {$t1} K and {$t2} K. Find its efficiency (%):", round($eff, 1), [round(($t2 / $t1) * 100, 1), 100, round($eff / 2, 1)], '%', 'η = (1 − T₂/T₁)×100% = '.G::f($eff, 1).'%.', 'medium', 1);
            },
            function () {
                $dq = G::r(200, 900);
                $dw = G::r(50, $dq - 20);

                return G::num("A system absorbs {$dq} J of heat and does {$dw} J of work. Find ΔU:", $dq - $dw, [$dq + $dw, $dw - $dq, $dq], ' J', "ΔU = Q − W = {$dq} − {$dw} = ".($dq - $dw).' J.', 'easy');
            },
            function () {
                $gamma = G::pick([['monoatomic', '5/3'], ['diatomic (rigid)', '7/5'], ['non-linear polyatomic', '4/3']]);

                return G::q("What is the adiabatic index γ = Cp/Cv for a {$gamma[0]} ideal gas?", $gamma[1], array_values(array_diff(['5/3', '7/5', '4/3', '1'], [$gamma[1]])), "γ = 1 + 2/f gives {$gamma[1]}.", 'medium');
            },
        );

        $shmWaves = G::mix(
            function () {
                $f = G::r(2, 40) * 10;

                return G::num("Find the time period of a wave with frequency {$f} Hz (in ms):", round(1000 / $f, 2), [$f, round($f / 1000, 2), round(500 / $f, 2)], ' ms', "T = 1/f = 1/{$f} s = ".G::f(1000 / $f).' ms.', 'easy');
            },
            function () {
                $l = G::r(2, 12);

                return G::q('If the length of a simple pendulum is made '.($l * $l).' times longer, its time period becomes:', "{$l} times", [($l * $l).' times', "1/{$l} times", (2 * $l).' times'], 'T = 2π√(L/g) ∝ √L ⇒ √'.($l * $l)." = {$l} times.", 'medium');
            },
            function () {
                $v = G::pick([330, 340, 350]);
                $f = G::r(2, 20) * 10;

                return G::num("Sound travels at {$v} m/s with frequency {$f} Hz. Find its wavelength:", round($v / $f, 2), [round($v * $f, 2), round($f / $v, 2), round(2 * ($v / $f), 2)], ' m', "λ = v/f = {$v}/{$f} = ".G::f($v / $f).' m.', 'easy');
            },
        );

        $modern = G::mix(
            function () {
                $hv = G::r(5, 12);
                $phi = G::r(1, $hv - 1);

                return G::num("Light of photon energy {$hv} eV falls on a metal of work function {$phi} eV. Find K_max:", $hv - $phi, [$hv + $phi, $phi, $hv], ' eV', "K_max = hν − φ₀ = {$hv} − {$phi} = ".($hv - $phi).' eV.', 'easy');
            },
            function () {
                $n = G::r(2, 5);
                $tHalf = G::r(2, 10);
                $frac = '1/'.(2 ** $n);

                return G::q("A sample has half-life {$tHalf} days. What fraction remains after ".($n * $tHalf).' days?', $frac, ['1/'.(2 * $n), '1/'.$n, G::frac($n - 1, $n)], "{$n} half-lives pass ⇒ (1/2)^{$n} = {$frac}.", 'medium');
            },
            function () {
                $n = G::r(1, 4);

                return G::num("Calculate the energy of an electron in the n = {$n} state of Hydrogen:", round(-13.6 / ($n * $n), 2), [round(13.6 / ($n * $n), 2), round(-13.6 / $n, 2), -13.6], ' eV', 'Eₙ = −13.6/n² = '.G::f(-13.6 / ($n * $n)).' eV.', 'hard');
            },
        );

        $semi = G::mix(
            G::conceptBank('Semiconductors & Logic Gates', [
                ['n-type Semiconductor', 'Doped with pentavalent donor impurities (P, As, Sb); majority carriers are electrons', 'Extra free electrons', 'easy'],
                ['p-type Semiconductor', 'Doped with trivalent acceptor impurities (B, Al, In); majority carriers are holes', 'Holes as majority carriers', 'easy'],
                ['Forward-biased p-n Junction', 'p-side connected to positive terminal; depletion layer width decreases', 'Low resistance, current flows', 'easy'],
                ['Reverse-biased p-n Junction', 'p-side connected to negative terminal; depletion layer widens', 'Very small reverse saturation current', 'easy'],
                ['Zener Diode', 'Heavily doped diode operated in reverse breakdown region for voltage regulation', 'Maintains constant output voltage', 'medium'],
                ['Full-Wave Rectifier', 'Converts both half-cycles of AC into pulsating DC; output ripple frequency = 2f', 'Double the input frequency', 'medium'],
                ['AND Gate', 'Output is 1 only when all inputs are 1 (Y = A · B)', 'Boolean multiplication', 'easy'],
                ['OR Gate', 'Output is 1 if at least one input is 1 (Y = A + B)', 'Boolean addition', 'easy'],
                ['NAND Gate', 'Universal gate: output is 0 only when all inputs are 1 (Y = (A·B)′)', 'NOT + AND', 'medium'],
                ['NOR Gate', 'Universal gate: output is 1 only when all inputs are 0 (Y = (A+B)′)', 'NOT + OR', 'medium'],
                ['XOR Gate', 'Output is 1 when inputs are different (A ≠ B)', 'Exclusive OR', 'hard'],
                ['Photodiode Operation', 'Always operated under reverse bias to measure light intensity via photocurrent', 'Detects optical signals', 'hard'],
            ]),
            function () {
                $f = G::pick([50, 60, 100]);

                return G::num("An AC signal of {$f} Hz feeds a full-wave rectifier. What is the fundamental ripple frequency at the output?", 2 * $f, [$f, $f / 2, 4 * $f], ' Hz', "Full-wave rectifier doubles the frequency: 2 × {$f} = ".(2 * $f).' Hz.', 'medium');
            }
        );

        $map = [
            'Units, Significant Figures & Dimensional Analysis' => $unitsDim,
            'Uniformly Accelerated Motion in 1D & 2D (Projectiles)' => $kinematics1D2D,
            'Kinematics & Relative Motion in 2D' => $kinematics1D2D,
            'Kinematics & Friction Dynamics' => G::mix($kinematics1D2D, $newtonsCircular),
            'Kinematics & Laws of Motion Quick Solvers' => G::mix($kinematics1D2D, $newtonsCircular),
            'Newtons Laws, Friction & Circular Motion Dynamics' => $newtonsCircular,
            'Work, Energy, Power & Potential Energy of a Spring' => $workEnergy,
            'Work-Energy Theorem & Conservation of Momentum' => $workEnergy,
            'Circular Motion & Work-Power-Energy' => G::mix($newtonsCircular, $workEnergy),
            'Work, Energy & Gravitation Formula Drills' => G::mix($workEnergy, $gravitation),
            'Center of Mass, Torque & Moment of Inertia' => $rotational,
            'Rotational Inertia, Torque & Angular Momentum Conservation' => $rotational,
            'System of Particles & Rotational Equilibrium' => $rotational,
            'Rigid Body Dynamics: Pure Rolling & Collision of Extended Bodies' => G::mix($rotational, $workEnergy),
            'Variable Mass Systems & Rocket Propulsion' => G::mix($workEnergy, $newtonsCircular),
            'Gravitation & Satellite Mechanics' => $gravitation,
            'Keplers Laws, Gravitational Potential & Escape Velocity' => $gravitation,
            'Gravitational Field of Continuous Bodies & Orbit Perturbations' => $gravitation,
            'Bernoullis Theorem, Surface Tension & Capillarity' => $fluids,
            'Elasticity, Fluid Statics & Fluid Dynamics (Bernoulli)' => $fluids,
            'Hookes Law, Modulus of Elasticity & Fluid Viscosity' => $fluids,
            'Fluid Dynamics: Viscous Flow & Terminal Velocity' => $fluids,
            'Coulombs Law, Electric Field & Gauss Theorem' => $electrostatics,
            'Electrostatic Potential & Capacitors in Series/Parallel' => $electrostatics,
            'Electrostatic Field & Capacitance' => $electrostatics,
            'Gauss Law Applications & Potential Calculations' => $electrostatics,
            'Boundary Value Electrostatics & Method of Images' => $electrostatics,
            'Drift Velocity, Ohms Law & Kirchhoffs Laws' => $circuits,
            'Potentiometer & Wheatstone Bridge Principles' => $circuits,
            'Current Electricity & Circuit Networks' => $circuits,
            'Kirchhoffs Laws & RC Transient Analysis' => $circuits,
            'Current Electricity & Magnetism Shortcut Techniques' => G::mix($circuits, $magnetismEmi),
            'Biot-Savart Law, Amperes Law & Cyclotron' => $magnetismEmi,
            'Magnetic Dipole Moment & Earths Magnetism' => $magnetismEmi,
            'Moving Charges in Magnetic Fields & Ampere-Maxwell Law' => $magnetismEmi,
            'Faradays Laws, Lenzs Law & Self/Mutual Inductance' => $magnetismEmi,
            'AC Circuit Analysis: RLC Series, Resonance & Power Factor' => $magnetismEmi,
            'Electromagnetic Induction & AC Circuits' => $magnetismEmi,
            'LCR AC Circuits & Electromagnetic Waves Spectrum' => $magnetismEmi,
            'Mutual Inductance & Coupled Oscillators' => G::mix($magnetismEmi, $shmWaves),
            'Electromagnetic Wave Equations & Poynting Vector' => $magnetismEmi,
            'Ray Optics, Prism & Wave Interference' => $optics,
            'Total Internal Reflection, Lens Makers Formula & Prism Dispersion' => $optics,
            'Huygens Principle, Interference & Youngs Double Slit Experiment' => $optics,
            'Diffraction at a Single Slit & Polarisation by Brewster Angle' => $optics,
            'Wave Optics: Interference & Single Slit Diffraction' => $optics,
            'Optics & Modern Physics High-Yield Problems' => G::mix($optics, $modern),
            'Carnot Engine Efficiency & Second Law of Thermodynamics' => $thermo,
            'First Law of Thermodynamics & Specific Heats (Cp, Cv)' => $thermo,
            'Thermal Properties, Heat Engines & Calorimetry' => $thermo,
            'Thermodynamic Processes & Specific Heat Ratios' => $thermo,
            'Ideal Gas Equation, Degrees of Freedom & Equipartition of Energy' => $thermo,
            'Mean Free Path & Speed Distributions (RMS, Average, Most Probable)' => $thermo,
            'Statistical Thermodynamics & Maxwell Speed Distribution' => $thermo,
            'Simple Harmonic Motion (SHM) Equations & Time Period' => $shmWaves,
            'Simple Harmonic Motion Dynamics & Damped Vibrations' => $shmWaves,
            'Doppler Effect, Standing Waves in Strings & Organ Pipes' => $shmWaves,
            'Doppler Effect with Moving Source, Observer & Wind' => $shmWaves,
            'Bohr Model of Hydrogen Atom & Energy Level Transitions' => $modern,
            'Bohr Atom & Nuclear Radioactive Decay' => $modern,
            'Photoelectric Effect & Einsteins Photoelectric Equation' => $modern,
            'Photoelectric Effect & de Broglie Dual Nature' => $modern,
            'Photoelectric Stopping Potential & Compton Scattering' => $modern,
            'de Broglie Wavelength & Davisson-Germer Experiment' => $modern,
            'Radioactive Decay Law, Half Life & Nuclear Binding Energy' => $modern,
            'Nuclear Fission, Fusion & Q-Value Calculations' => $modern,
            'Atomic Transitions, X-Rays & Nuclear Reactions' => $modern,
            'p-n Junction Diode, Rectifier & Zener Diode Regulation' => $semi,
            'Semiconductor Diodes & Logic Gates' => $semi,
            'Semiconductor Junctions & Transistor Characteristics' => $semi,
        ];

        foreach ($map as $subtopic => $gen) {
            $g["Physics|{$subtopic}"] = $gen;
        }

        return $g;
    }
}
