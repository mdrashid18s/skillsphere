/**
 * SAMPLE question bank for the demo adapter only.
 *
 * Real deployments store questions in `questions` + `question_options` and never ship
 * correct answers to the browser before submission. This file exists so the UI can be
 * exercised end-to-end without a backend; in demo mode the answer key is necessarily
 * in the client bundle and therefore NOT secure.
 */
import type { Difficulty } from "@/types/test";

export interface QuestionRecord {
  id: string;
  subtopicId: string;
  difficulty: Difficulty;
  text: string;
  /** options[0] is always the correct answer here; order is shuffled per attempt. */
  options: [string, string, string, string];
  explanation: string;
  marks: number;
}

/* ------------------------------------------------------------------ RNG */

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
function pick<T>(r: Rng, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)] as T;
}

/* --------------------------------------------------------------- helpers */

interface Draft {
  difficulty: Difficulty;
  text: string;
  answer: string;
  distractors: string[];
  explanation: string;
}

type Gen = (r: Rng) => Draft;

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));

/** Numeric question: unit appended, distractors deduplicated and padded. */
function num(difficulty: Difficulty, text: string, answer: number, wrong: number[], unit: string, explanation: string): Draft {
  const a = fmt(answer);
  const seen = new Set([a]);
  const ds: string[] = [];
  const candidates = [...wrong, answer * 2, answer / 2, answer + 1, answer * 3, answer - 1, answer * 10];
  for (const w of candidates) {
    const s = fmt(w);
    if (!seen.has(s) && w > -1e9 && Number.isFinite(w)) {
      seen.add(s);
      ds.push(s);
    }
    if (ds.length === 3) break;
  }
  const u = unit ? ` ${unit}` : "";
  return { difficulty, text, answer: a + u, distractors: ds.map((d) => d + u), explanation };
}

/** Lookup-table question: distractors drawn from other rows' answers. */
function table(difficulty: Difficulty, rows: readonly (readonly [string, string])[], template: (prompt: string) => string, explain: (p: string, a: string) => string): Gen {
  return (r) => {
    const [prompt, answer] = pick(r, rows);
    const pool = Array.from(new Set(rows.map((x) => x[1]).filter((x) => x !== answer)));
    const ds: string[] = [];
    while (ds.length < 3 && pool.length) ds.push(pool.splice(Math.floor(r() * pool.length), 1)[0] as string);
    return { difficulty, text: template(prompt), answer, distractors: ds, explanation: explain(prompt, answer) };
  };
}

const fixed = (difficulty: Difficulty, text: string, answer: string, distractors: [string, string, string], explanation: string): Gen => () => ({
  difficulty,
  text,
  answer,
  distractors,
  explanation,
});

/* ------------------------------------------------------------ generators */

const G: Record<string, Gen[]> = {
  /* ---------------- PHYSICS ---------------- */
  "straight-line-motion": [
    (r) => {
      const a = int(r, 2, 6), t = int(r, 3, 10);
      return num("easy", `A body starts from rest with a uniform acceleration of ${a} m/s². What is its velocity after ${t} s?`, a * t, [a + t, (a * t) / 2, a * t * t], "m/s", `v = u + at = 0 + ${a} × ${t} = ${a * t} m/s.`);
    },
    (r) => {
      const u = int(r, 2, 10), a = pick(r, [2, 4, 6]), t = int(r, 2, 6);
      const s = u * t + 0.5 * a * t * t;
      return num("medium", `A cyclist moving at ${u} m/s accelerates uniformly at ${a} m/s² for ${t} s. Distance covered in this time?`, s, [u * t + a * t * t, u * t, 0.5 * a * t * t], "m", `s = ut + ½at² = ${u}×${t} + ½×${a}×${t}² = ${fmt(s)} m.`);
    },
    (r) => {
      const u = pick(r, [10, 20, 30, 40]), a = pick(r, [2, 4, 5]);
      const s = (u * u) / (2 * a);
      return num("hard", `A car moving at ${u} m/s applies brakes producing a uniform retardation of ${a} m/s². Find the stopping distance.`, s, [(u * u) / a, u / (2 * a), (2 * u * u) / a], "m", `v² = u² − 2as ⇒ 0 = ${u}² − 2×${a}×s ⇒ s = ${fmt(s)} m.`);
    },
    fixed("easy", "The slope of a position–time graph gives the", "velocity", ["acceleration", "displacement", "jerk"], "Slope of x–t graph = dx/dt = velocity."),
    fixed("medium", "The area under a velocity–time graph represents", "displacement", ["acceleration", "speed", "force"], "∫v dt over the interval gives displacement."),
  ],
  "projectile-motion": [
    (r) => {
      const t = int(r, 1, 5), h = 5 * t * t;
      return num("easy", `A stone is thrown horizontally from a cliff ${h} m high. How long does it take to reach the ground? (g = 10 m/s²)`, t, [t * 2, h / 10, t + 1], "s", `h = ½gt² ⇒ t = √(2h/g) = √(${2 * h}/10) = ${t} s. Horizontal velocity does not affect fall time.`);
    },
    (r) => {
      const u = pick(r, [10, 20, 30, 40, 50]);
      return num("medium", `A ball is projected at 45° with a speed of ${u} m/s. What is its horizontal range? (g = 10 m/s²)`, (u * u) / 10, [(u * u) / 20, (u * u) / 5, u / 10], "m", `R = u² sin 2θ / g = ${u}² × 1 / 10 = ${(u * u) / 10} m.`);
    },
    (r) => {
      const u = pick(r, [20, 40, 60]);
      const H = (u * u) / 80;
      return num("hard", `A projectile is launched at 30° to the horizontal with speed ${u} m/s. Find the maximum height reached. (g = 10 m/s²)`, H, [(u * u) / 20, (u * u) / 40, (u * u) / 160], "m", `H = u² sin²θ / 2g = ${u}² × (1/4) / 20 = ${fmt(H)} m.`);
    },
    fixed("easy", "For a projectile on level ground, the range is maximum when the angle of projection is", "45°", ["30°", "60°", "90°"], "R ∝ sin 2θ, which is maximum (=1) at 2θ = 90°, i.e. θ = 45°."),
    fixed("medium", "At the highest point of a projectile's path, its velocity is", "horizontal and equal to u cos θ", ["zero", "vertical", "equal to u"], "The vertical component vanishes; the horizontal component u cos θ is unchanged (no air resistance)."),
  ],
  "newtons-laws": [
    (r) => {
      const m = int(r, 2, 12), a = int(r, 2, 8);
      return num("easy", `What net force is required to give a ${m} kg body an acceleration of ${a} m/s²?`, m * a, [m + a, m / a, m * a * a], "N", `F = ma = ${m} × ${a} = ${m * a} N.`);
    },
    (r) => {
      const m1 = int(r, 2, 6), m2 = int(r, 2, 6), F = (m1 + m2) * int(r, 1, 4);
      const a = F / (m1 + m2);
      return num("medium", `Two blocks of ${m1} kg and ${m2} kg lie in contact on a frictionless floor. A ${F} N force pushes the ${m1} kg block. Force exerted by it on the ${m2} kg block?`, m2 * a, [m1 * a, F, F / 2], "N", `a = F/(m₁+m₂) = ${fmt(a)} m/s². Contact force = m₂a = ${fmt(m2 * a)} N.`);
    },
    (r) => {
      const m = pick(r, [50, 60, 70]), a = pick(r, [2, 3, 5]);
      return num("hard", `A ${m} kg person stands on a weighing scale in a lift accelerating upward at ${a} m/s². What does the scale read (in newtons)? (g = 10 m/s²)`, m * (10 + a), [m * 10, m * (10 - a), m * a], "N", `N − mg = ma ⇒ N = m(g + a) = ${m} × ${10 + a} = ${m * (10 + a)} N.`);
    },
    fixed("easy", "Newton's first law of motion is also called the law of", "inertia", ["momentum", "action and reaction", "gravitation"], "The first law describes inertia: a body continues in its state unless acted on by a net external force."),
    fixed("medium", "A rocket works on the principle of conservation of", "linear momentum", ["energy", "mass", "angular momentum"], "Exhaust gases gain backward momentum; the rocket gains equal forward momentum (Newton's third law)."),
  ],
  friction: [
    (r) => {
      const m = int(r, 2, 10), mu = pick(r, [0.2, 0.3, 0.4, 0.5]);
      return num("easy", `A ${m} kg block rests on a floor with coefficient of kinetic friction ${mu}. Friction force while sliding? (g = 10 m/s²)`, mu * m * 10, [m * 10, mu * m, m * 10 * (1 - mu)], "N", `f = μmg = ${mu} × ${m} × 10 = ${fmt(mu * m * 10)} N.`);
    },
    (r) => {
      const m = pick(r, [2, 4, 5]), mu = pick(r, [0.2, 0.25]), F = m * 10 * mu + m * int(r, 1, 4);
      const a = (F - mu * m * 10) / m;
      return num("medium", `A ${F} N horizontal force pulls a ${m} kg block on a surface with μ = ${mu}. Acceleration of the block? (g = 10 m/s²)`, a, [F / m, a + mu * 10, (F + mu * m * 10) / m], "m/s²", `a = (F − μmg)/m = (${F} − ${fmt(mu * m * 10)})/${m} = ${fmt(a)} m/s².`);
    },
    table("hard", [["1/√3", "30°"], ["1", "45°"], ["√3", "60°"]] as const, (p) => `The coefficient of static friction between a block and an incline is ${p}. The angle of repose is`, (p, a) => `tan θ = μ = ${p} ⇒ θ = ${a}.`),
    fixed("easy", "Friction always acts", "opposite to the relative motion (or tendency) between surfaces", ["in the direction of motion", "perpendicular to the surface", "only on moving bodies"], "Friction opposes relative motion or its tendency at the contact."),
  ],
  "work-energy-theorem": [
    (r) => {
      const F = int(r, 5, 40), d = int(r, 2, 15);
      return num("easy", `A constant force of ${F} N moves an object ${d} m in its own direction. Work done?`, F * d, [F + d, F / d, (F * d) / 2], "J", `W = Fd cos 0° = ${F} × ${d} = ${F * d} J.`);
    },
    (r) => {
      const m = int(r, 2, 10), v = int(r, 2, 10);
      return num("medium", `Kinetic energy of a ${m} kg ball moving at ${v} m/s?`, 0.5 * m * v * v, [m * v * v, m * v, 0.5 * m * v], "J", `KE = ½mv² = ½ × ${m} × ${v}² = ${fmt(0.5 * m * v * v)} J.`);
    },
    (r) => {
      const v = pick(r, [10, 20, 30, 40]), h = (v * v) / 20;
      return num("hard", `A ball is dropped from a height of ${h} m. Its speed just before hitting the ground is (g = 10 m/s², no air resistance)`, v, [v / 2, v * 2, h], "m/s", `mgh = ½mv² ⇒ v = √(2gh) = √(${2 * 10 * h}) = ${v} m/s.`);
    },
    fixed("medium", "The work done by a centripetal force on a body in uniform circular motion is", "zero", ["positive", "negative", "maximum"], "The force is perpendicular to displacement at every instant, so W = Fd cos 90° = 0."),
  ],
  power: [
    (r) => {
      const W = int(r, 2, 20) * 100, t = pick(r, [4, 5, 10, 20]);
      return num("easy", `A machine does ${W} J of work in ${t} s. Its power is`, W / t, [W * t, W / (2 * t), t / W], "W", `P = W/t = ${W}/${t} = ${fmt(W / t)} W.`);
    },
    (r) => {
      const F = int(r, 2, 10) * 100, v = int(r, 2, 20);
      return num("medium", `A car's engine applies ${F} N of force while moving at a steady ${v} m/s. Power delivered?`, F * v, [F / v, F + v, (F * v) / 2], "W", `P = Fv = ${F} × ${v} = ${F * v} W.`);
    },
    (r) => {
      const m = pick(r, [50, 100, 200]), h = pick(r, [10, 15, 20]), t = pick(r, [10, 20, 25]);
      return num("hard", `A motor lifts a ${m} kg load through ${h} m in ${t} s. Minimum power of the motor? (g = 10 m/s²)`, (m * 10 * h) / t, [(m * h) / t, m * 10 * h, (m * 10 * h) / (2 * t)], "W", `P = mgh/t = ${m}×10×${h}/${t} = ${fmt((m * 10 * h) / t)} W.`);
    },
    fixed("easy", "1 horsepower is approximately", "746 W", ["1000 W", "550 W", "100 W"], "1 hp ≈ 746 W."),
  ],
  "ohms-law": [
    (r) => {
      const I = int(r, 1, 6), R = int(r, 2, 12);
      return num("easy", `A current of ${I} A flows through a ${R} Ω resistor. Potential difference across it?`, I * R, [I + R, R / I, I * R * 2], "V", `V = IR = ${I} × ${R} = ${I * R} V.`);
    },
    (r) => {
      const R = pick(r, [2, 4, 5, 10]), I = int(r, 1, 6), V = I * R;
      return num("medium", `A ${V} V battery is connected across a ${R} Ω resistor. Current drawn?`, I, [V * R, R / V, I * 2], "A", `I = V/R = ${V}/${R} = ${I} A.`);
    },
    (r) => {
      const V = pick(r, [10, 20, 30, 60]), R = pick(r, [5, 10, 20]);
      return num("hard", `Power dissipated in a ${R} Ω resistor connected to ${V} V?`, (V * V) / R, [V / R, V * R, (V * V) / (2 * R)], "W", `P = V²/R = ${V}²/${R} = ${fmt((V * V) / R)} W.`);
    },
    fixed("easy", "The SI unit of resistance is", "ohm", ["volt", "ampere", "siemens"], "Resistance is measured in ohms (Ω) = V/A."),
  ],
  "resistor-networks": [
    (r) => {
      const a = int(r, 1, 10), b = int(r, 1, 10), c = int(r, 1, 10);
      return num("easy", `Three resistors of ${a} Ω, ${b} Ω and ${c} Ω are connected in series. Equivalent resistance?`, a + b + c, [a * b * c, (a + b + c) / 3, a + b], "Ω", `In series R = R₁ + R₂ + R₃ = ${a + b + c} Ω.`);
    },
    table("medium", [["3 Ω and 6 Ω", "2 Ω"], ["4 Ω and 12 Ω", "3 Ω"], ["6 Ω and 12 Ω", "4 Ω"], ["10 Ω and 15 Ω", "6 Ω"], ["20 Ω and 30 Ω", "12 Ω"]] as const, (p) => `Equivalent resistance of ${p} connected in parallel?`, (p, a) => `1/R = 1/R₁ + 1/R₂ ⇒ R = R₁R₂/(R₁+R₂) = ${a}.`),
    (r) => {
      const [b, c, p] = pick(r, [[6, 3, 2], [4, 12, 3], [12, 6, 4], [10, 10, 5]] as const);
      const a = int(r, 1, 8);
      return num("hard", `A ${a} Ω resistor is in series with a parallel combination of ${b} Ω and ${c} Ω. Total resistance?`, a + p, [a + b + c, p, a + (b + c) / 2], "Ω", `${b} ∥ ${c} = ${p} Ω; total = ${a} + ${p} = ${a + p} Ω.`);
    },
  ],

  /* ---------------- CHEMISTRY ---------------- */
  "bohr-model": [
    (r) => {
      const n = int(r, 1, 4);
      return num("easy", `Energy of the electron in the n = ${n} orbit of a hydrogen atom is`, -13.6 / (n * n), [-13.6 / n, -13.6 * n, 13.6 / (n * n)], "eV", `Eₙ = −13.6/n² eV = −13.6/${n * n} = ${fmt(-13.6 / (n * n))} eV.`);
    },
    (r) => {
      const n = int(r, 1, 4);
      return num("medium", `Radius of the n = ${n} Bohr orbit of hydrogen (r₁ = 0.529 Å)?`, 0.529 * n * n, [0.529 * n, 0.529 / n, 0.529 * n * n * n], "Å", `rₙ = r₁n² = 0.529 × ${n * n} = ${fmt(0.529 * n * n)} Å.`);
    },
    table("hard", [["n = 2 → n = 1", "10.2 eV"], ["n = 3 → n = 2", "1.89 eV"], ["n = 3 → n = 1", "12.09 eV"], ["n = 4 → n = 2", "2.55 eV"]] as const, (p) => `Energy of the photon emitted when a hydrogen electron moves ${p}?`, (p, a) => `ΔE = 13.6(1/n₁² − 1/n₂²) eV for ${p} gives ${a}.`),
  ],
  "quantum-numbers": [
    (r) => {
      const n = int(r, 1, 5);
      return num("easy", `Maximum number of electrons that can be accommodated in the shell n = ${n}?`, 2 * n * n, [n * n, 2 * n, 8], "", `Maximum electrons = 2n² = 2 × ${n * n} = ${2 * n * n}.`);
    },
    table("medium", [["s", "1"], ["p", "3"], ["d", "5"], ["f", "7"]] as const, (p) => `How many orbitals are present in a ${p} subshell?`, (p, a) => `Number of orbitals = 2l + 1, giving ${a} for the ${p} subshell.`),
    table("hard", [["n = 3, l = 1", "6"], ["n = 4, l = 2", "10"], ["n = 2, l = 0", "2"], ["n = 4, l = 3", "14"]] as const, (p) => `Maximum number of electrons with quantum numbers ${p}?`, (p, a) => `Electrons = 2(2l + 1); for ${p} this is ${a}.`),
    fixed("medium", "Which quantum number describes the orientation of an orbital in space?", "Magnetic quantum number (mₗ)", ["Principal (n)", "Azimuthal (l)", "Spin (mₛ)"], "mₗ ranges −l…+l and specifies orientation."),
  ],
  "molar-mass": [
    table("easy", [["H₂O", "18 g/mol"], ["CO₂", "44 g/mol"], ["NaCl", "58.5 g/mol"], ["H₂SO₄", "98 g/mol"], ["CaCO₃", "100 g/mol"], ["NH₃", "17 g/mol"], ["CH₄", "16 g/mol"], ["NaOH", "40 g/mol"]] as const, (p) => `What is the molar mass of ${p}?`, (p, a) => `Sum of atomic masses in ${p} = ${a}.`),
    (r) => {
      const [f, M] = pick(r, [["H₂O", 18], ["CO₂", 44], ["NaOH", 40], ["CaCO₃", 100], ["CH₄", 16]] as const);
      const n = pick(r, [0.5, 1, 2, 3, 5]);
      return num("medium", `How many moles are present in ${fmt(n * M)} g of ${f}?`, n, [n * 2, n * M, M / (n * M) + 1], "mol", `n = mass / M = ${fmt(n * M)} / ${M} = ${fmt(n)} mol.`);
    },
    (r) => {
      const n = pick(r, [0.5, 2, 3]);
      return num("hard", `Number of molecules in ${fmt(n * 18)} g of water (× 10²³)?`, Number((n * 6.022).toFixed(2)), [6.02, Number((n * 6.022 * 2).toFixed(2)), Number((n * 3.011).toFixed(2))], "× 10²³", `n = ${fmt(n * 18)}/18 = ${n} mol; N = n × 6.022 × 10²³ = ${fmt(n * 6.022)} × 10²³.`);
    },
  ],
  stoichiometry: [
    (r) => {
      const x = pick(r, [2, 4, 6, 8]);
      return num("easy", `2H₂ + O₂ → 2H₂O. Mass of water formed from ${x} g of H₂ (excess O₂)?`, 9 * x, [18 * x, 4.5 * x, x + 16], "g", `${x} g H₂ = ${x / 2} mol → ${x / 2} mol H₂O = ${9 * x} g.`);
    },
    (r) => {
      const m = pick(r, [50, 100, 200, 250]);
      return num("medium", `CaCO₃ → CaO + CO₂. Mass of CO₂ released on heating ${m} g CaCO₃ completely?`, 0.44 * m, [0.56 * m, m, 0.22 * m], "g", `100 g CaCO₃ gives 44 g CO₂ ⇒ ${m} g gives ${fmt(0.44 * m)} g.`);
    },
    table("hard", [["2 mol N₂ and 3 mol H₂", "H₂; 2 mol NH₃"], ["1 mol N₂ and 6 mol H₂", "N₂; 2 mol NH₃"], ["3 mol N₂ and 6 mol H₂", "H₂; 4 mol NH₃"]] as const, (p) => `N₂ + 3H₂ → 2NH₃. Starting with ${p}, identify the limiting reagent and the ammonia formed.`, (p, a) => `Compare the mole ratio 1 : 3. With ${p}, the limiting reagent and yield are: ${a}.`),
  ],
  "bond-types": [
    table("medium", [["N₂", "3"], ["O₂", "2"], ["H₂", "1"], ["F₂", "1"], ["O₂⁺", "2.5"], ["O₂⁻", "1.5"]] as const, (p) => `According to MO theory, the bond order of ${p} is`, (p, a) => `Bond order = (Nb − Na)/2 = ${a} for ${p}.`),
    fixed("easy", "The bond in sodium chloride is", "ionic", ["covalent", "metallic", "hydrogen"], "Na transfers an electron to Cl forming Na⁺ and Cl⁻ held by electrostatic attraction."),
    fixed("easy", "Which molecule contains a triple bond?", "N₂", ["O₂", "H₂O", "CH₄"], "N≡N has one σ and two π bonds."),
    fixed("hard", "Which of the following has the highest lattice energy?", "MgO", ["NaCl", "KCl", "NaF"], "MgO has doubly charged small ions; lattice energy ∝ q₁q₂/r."),
  ],
  vsepr: [
    table("medium", [["CH₄", "tetrahedral"], ["NH₃", "trigonal pyramidal"], ["H₂O", "bent"], ["CO₂", "linear"], ["BF₃", "trigonal planar"], ["SF₆", "octahedral"], ["PCl₅", "trigonal bipyramidal"], ["XeF₄", "square planar"]] as const, (p) => `According to VSEPR theory, the shape of ${p} is`, (p, a) => `Counting bond pairs and lone pairs around the central atom of ${p} gives a ${a} geometry.`),
    table("hard", [["SF₄", "see-saw"], ["ClF₃", "T-shaped"], ["XeF₂", "linear"], ["BrF₅", "square pyramidal"]] as const, (p) => `What is the molecular shape of ${p}?`, (p, a) => `Lone pairs occupy positions minimising repulsion, giving ${p} a ${a} shape.`),
    fixed("easy", "The H–O–H bond angle in water is approximately", "104.5°", ["109.5°", "120°", "180°"], "Two lone pairs compress the tetrahedral angle from 109.5° to ~104.5°."),
  ],
  "ph-scale": [
    (r) => {
      const n = int(r, 1, 6);
      return num("easy", `The pH of a solution with [H⁺] = 10⁻${n} M is`, n, [14 - n, -n, n + 1], "", `pH = −log[H⁺] = ${n}.`);
    },
    (r) => {
      const p = int(r, 2, 12);
      return num("medium", `At 25 °C a solution has pOH = ${p}. Its pH is`, 14 - p, [p, 7 + p / 2, 14 + p], "", `pH + pOH = 14 ⇒ pH = ${14 - p}.`);
    },
    (r) => {
      const n = int(r, 1, 4);
      return num("hard", `pH of a 10⁻${n} M NaOH solution at 25 °C?`, 14 - n, [n, 7, 14 + n], "", `[OH⁻] = 10⁻${n} ⇒ pOH = ${n} ⇒ pH = 14 − ${n} = ${14 - n}.`);
    },
    fixed("easy", "A solution with pH 7 at 25 °C is", "neutral", ["acidic", "basic", "buffered"], "Pure water at 25 °C has [H⁺] = [OH⁻] = 10⁻⁷ M."),
  ],
  neutralisation: [
    table("easy", [["HCl + NaOH", "NaCl"], ["H₂SO₄ + KOH", "K₂SO₄"], ["HNO₃ + NaOH", "NaNO₃"], ["HCl + NH₄OH", "NH₄Cl"]] as const, (p) => `Which salt is formed in the neutralisation ${p}?`, (p, a) => `Acid + base → salt + water: ${p} gives ${a}.`),
    (r) => {
      const V2 = pick(r, [20, 25, 50]), M2 = pick(r, [0.1, 0.2]), M1 = pick(r, [0.1, 0.2, 0.5]);
      return num("medium", `Volume of ${M1} M NaOH needed to neutralise ${V2} mL of ${M2} M HCl?`, (M2 * V2) / M1, [(M1 * V2) / M2, V2, (2 * M2 * V2) / M1], "mL", `M₁V₁ = M₂V₂ ⇒ V₁ = ${M2}×${V2}/${M1} = ${fmt((M2 * V2) / M1)} mL.`);
    },
    (r) => {
      const V2 = pick(r, [10, 20, 25]), M = pick(r, [0.1, 0.2]);
      return num("hard", `Volume of ${M} M NaOH needed to completely neutralise ${V2} mL of ${M} M H₂SO₄?`, 2 * V2, [V2, V2 / 2, 4 * V2], "mL", `H₂SO₄ is diprotic: n(OH⁻) = 2 × n(H₂SO₄) ⇒ V = 2 × ${V2} = ${2 * V2} mL.`);
    },
  ],

  /* ---------------- MATHEMATICS ---------------- */
  "linear-equations": [
    (r) => {
      const a = int(r, 2, 9), x = int(r, -5, 12), b = int(r, 1, 20);
      return num("easy", `Solve for x: ${a}x + ${b} = ${a * x + b}`, x, [x + 1, -x, (a * x + b) / a], "", `${a}x = ${a * x + b} − ${b} = ${a * x} ⇒ x = ${x}.`);
    },
    (r) => {
      const a = int(r, 2, 5), x = int(r, 1, 9), b = int(r, 1, 6), c = a + int(r, 1, 3);
      const d = a * (x + b) - c * x;
      return num("medium", `Solve: ${a}(x + ${b}) = ${c}x ${d >= 0 ? "+" : "−"} ${Math.abs(d)}`, x, [x + b, -x, x * 2], "", `${a}x + ${a * b} = ${c}x ${d >= 0 ? "+" : "−"} ${Math.abs(d)} ⇒ ${c - a}x = ${a * b - d} ⇒ x = ${x}.`);
    },
    (r) => {
      const x = int(r, 1, 8), y = int(r, 1, 8);
      return num("hard", `If x + y = ${x + y} and x − y = ${x - y}, find xy.`, x * y, [x + y, x * x, (x + y) * (x - y)], "", `Adding: 2x = ${2 * x} ⇒ x = ${x}; y = ${y}; xy = ${x * y}.`);
    },
  ],
  "quadratic-equations": [
    (r) => {
      const p = int(r, 1, 9), q = int(r, 1, 9);
      return num("easy", `Sum of the roots of x² − ${p + q}x + ${p * q} = 0?`, p + q, [p * q, -(p + q), p - q], "", `Sum = −b/a = ${p + q}.`);
    },
    (r) => {
      const a = int(r, 1, 4), b = int(r, 1, 12), c = int(r, 1, 20);
      return num("medium", `Product of the roots of ${a}x² + ${b}x + ${c} = 0?`, c / a, [-b / a, -c / a, b / a], "", `Product = c/a = ${c}/${a} = ${fmt(c / a)}.`);
    },
    (r) => {
      const c = pick(r, [4, 9, 16, 25, 36]);
      const k = 2 * Math.sqrt(c);
      return num("hard", `For what positive value of k does x² + kx + ${c} = 0 have equal roots?`, k, [Math.sqrt(c), c / 2, 4 * c], "", `Equal roots ⇒ D = k² − 4·${c} = 0 ⇒ k = ${k}.`);
    },
  ],
  differentiation: [
    (r) => {
      const a = int(r, 2, 9), n = int(r, 2, 6);
      return { difficulty: "easy", text: `d/dx (${a}x^${n}) equals`, answer: `${a * n}x^${n - 1}`, distractors: [`${a}x^${n - 1}`, `${a * n}x^${n}`, `${a}x^${n + 1}/${n + 1}`], explanation: `Power rule: d/dx(axⁿ) = anxⁿ⁻¹ = ${a * n}x^${n - 1}.` };
    },
    (r) => {
      const a = int(r, 1, 6), b = int(r, -5, 9), p = int(r, 1, 5);
      return num("medium", `If f(x) = ${a}x² ${b >= 0 ? "+" : "−"} ${Math.abs(b)}x, find f′(${p}).`, 2 * a * p + b, [a * p * p + b * p, a * p + b, 2 * a + b], "", `f′(x) = ${2 * a}x ${b >= 0 ? "+" : "−"} ${Math.abs(b)} ⇒ f′(${p}) = ${2 * a * p + b}.`);
    },
    (r) => {
      const k = int(r, 1, 9), p = int(r, 1, 4);
      return num("hard", `Slope of the tangent to y = x³ − ${k}x at x = ${p}?`, 3 * p * p - k, [p * p * p - k * p, 3 * p - k, 3 * p * p + k], "", `dy/dx = 3x² − ${k} = 3(${p * p}) − ${k} = ${3 * p * p - k}.`);
    },
    fixed("medium", "d/dx (sin x · cos x) equals", "cos 2x", ["sin 2x", "−sin 2x", "cos²x"], "sin x cos x = ½ sin 2x ⇒ derivative = cos 2x."),
  ],
  integration: [
    (r) => {
      const k = int(r, 2, 8), a = int(r, 1, 6);
      return num("easy", `Evaluate ∫₀^${a} ${k}x dx`, (k * a * a) / 2, [k * a * a, k * a, (k * a) / 2], "", `= ${k}·x²/2 |₀^${a} = ${fmt((k * a * a) / 2)}.`);
    },
    (r) => {
      const a = pick(r, [3, 6, 9]);
      return num("medium", `Evaluate ∫₀^${a} x² dx`, (a * a * a) / 3, [a * a, (a * a * a) / 2, a * a * a], "", `= x³/3 |₀^${a} = ${a ** 3}/3 = ${(a * a * a) / 3}.`);
    },
    (r) => {
      const a = int(r, 1, 5), b = int(r, 1, 6);
      return num("hard", `Evaluate ∫₀^${a} (2x + ${b}) dx`, a * a + a * b, [a * a + b, 2 * a + b, a * a * 2 + a * b], "", `= [x² + ${b}x]₀^${a} = ${a * a} + ${a * b} = ${a * a + a * b}.`);
    },
    fixed("medium", "∫ (1/x) dx equals", "ln|x| + C", ["−1/x² + C", "x⁰ + C", "eˣ + C"], "d/dx(ln|x|) = 1/x."),
  ],
  "trig-ratios": [
    table("easy", [["sin 30°", "1/2"], ["cos 60°", "1/2"], ["sin 90°", "1"], ["tan 45°", "1"], ["cos 30°", "√3/2"], ["tan 60°", "√3"], ["tan 30°", "1/√3"], ["sin 45°", "1/√2"], ["cos 90°", "0"]] as const, (p) => `The value of ${p} is`, (p, a) => `Standard value: ${p} = ${a}.`),
    table("medium", [["2 sin 30° cos 30°", "√3/2"], ["sin²45° + cos²45°", "1"], ["tan 45° + sin 30°", "3/2"], ["cos²30° − sin²30°", "1/2"]] as const, (p) => `Evaluate ${p}.`, (p, a) => `Substituting standard values, ${p} = ${a}.`),
    (r) => {
      const [p, b, h] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]] as const);
      return { difficulty: "hard", text: `If sin θ = ${p}/${h} (θ acute), then tan θ equals`, answer: `${p}/${b}`, distractors: [`${b}/${p}`, `${b}/${h}`, `${h}/${b}`], explanation: `cos θ = ${b}/${h} (Pythagoras) ⇒ tan θ = sin/cos = ${p}/${b}.` };
    },
  ],
  "trig-identities": [
    (r) => {
      const [p, b, h] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17]] as const);
      return { difficulty: "medium", text: `If cos θ = ${b}/${h} (θ acute), then sec θ + tan θ equals`, answer: `${h + p}/${b}`, distractors: [`${h - p}/${b}`, `${b + p}/${h}`, `${h}/${p}`], explanation: `sec θ = ${h}/${b}, tan θ = ${p}/${b} ⇒ sum = ${h + p}/${b}.` };
    },
    fixed("easy", "sin²θ + cos²θ equals", "1", ["0", "2", "tan²θ"], "Fundamental Pythagorean identity."),
    fixed("easy", "1 + tan²θ equals", "sec²θ", ["cosec²θ", "cot²θ", "1"], "Divide sin²θ + cos²θ = 1 by cos²θ."),
    fixed("hard", "(1 − cos 2θ) / sin 2θ simplifies to", "tan θ", ["cot θ", "sin θ", "2 tan θ"], "1 − cos 2θ = 2sin²θ, sin 2θ = 2 sin θ cos θ ⇒ tan θ."),
    fixed("medium", "sin(A + B) equals", "sin A cos B + cos A sin B", ["sin A sin B + cos A cos B", "sin A cos B − cos A sin B", "cos A cos B − sin A sin B"], "Standard compound-angle formula."),
  ],
  "central-tendency": [
    (r) => {
      const xs = Array.from({ length: 5 }, () => int(r, 2, 30));
      const mean = xs.reduce((s, x) => s + x, 0) / 5;
      return num("easy", `Find the mean of ${xs.join(", ")}.`, mean, [mean + 1, Math.max(...xs), xs.reduce((s, x) => s + x, 0)], "", `Sum = ${xs.reduce((s, x) => s + x, 0)}; mean = sum/5 = ${fmt(mean)}.`);
    },
    (r) => {
      const xs = Array.from({ length: 6 }, () => int(r, 1, 40)).sort((a, b) => a - b);
      const med = ((xs[2] as number) + (xs[3] as number)) / 2;
      return num("medium", `Find the median of ${[...xs].reverse().join(", ")}.`, med, [xs[2] as number, xs[3] as number, xs.reduce((s, x) => s + x, 0) / 6], "", `Sorted: ${xs.join(", ")}. Median = (${xs[2]} + ${xs[3]})/2 = ${fmt(med)}.`);
    },
    (r) => {
      const n = pick(r, [5, 8, 10]), m = int(r, 10, 30), x = int(r, 31, 60);
      const nm = (n * m + x) / (n + 1);
      return num("hard", `The mean of ${n} observations is ${m}. If an observation ${x} is added, the new mean is`, nm, [m, (m + x) / 2, (n * m + x) / n], "", `New mean = (${n}×${m} + ${x})/${n + 1} = ${fmt(nm)}.`);
    },
  ],
  probability: [
    table("easy", [["getting a head on one toss of a fair coin", "1/2"], ["getting two heads when tossing two coins", "1/4"], ["rolling a 6 with one die", "1/6"], ["rolling an even number with one die", "1/2"]] as const, (p) => `What is the probability of ${p}?`, (p, a) => `Favourable / total outcomes: ${a}.`),
    table("medium", [["7", "1/6"], ["2", "1/36"], ["12", "1/36"], ["10", "1/12"], ["8", "5/36"]] as const, (p) => `Two fair dice are rolled. Probability that the sum is ${p}?`, (p, a) => `Count ordered pairs summing to ${p} out of 36 ⇒ ${a}.`),
    table("hard", [["a king or a heart", "4/13"], ["a face card", "3/13"], ["a red ace", "1/26"], ["neither a heart nor a king", "9/13"]] as const, (p) => `A card is drawn from a well-shuffled deck of 52. Probability of drawing ${p}?`, (p, a) => `Use inclusion–exclusion on the 52-card sample space: P(${p}) = ${a}.`),
  ],

  /* ---------------- BIOLOGY ---------------- */
  "cell-organelles": [
    table("easy", [["Mitochondria", "ATP production (cellular respiration)"], ["Ribosome", "Protein synthesis"], ["Chloroplast", "Photosynthesis"], ["Lysosome", "Intracellular digestion"], ["Golgi apparatus", "Packaging and secretion"], ["Nucleus", "Stores genetic material"]] as const, (p) => `The primary function of the ${p.toLowerCase()} is`, (p, a) => `${p}: ${a.toLowerCase()}.`),
    fixed("medium", "Which organelle is known as the 'suicide bag' of the cell?", "Lysosome", ["Peroxisome", "Vacuole", "Centrosome"], "Lysosomes contain hydrolytic enzymes that can digest the cell."),
    fixed("medium", "Ribosomes of prokaryotes are of the type", "70S", ["80S", "60S", "90S"], "Prokaryotic ribosomes are 70S (50S + 30S)."),
    fixed("hard", "Which organelles contain their own DNA?", "Mitochondria and chloroplasts", ["Golgi and ER", "Lysosomes and ribosomes", "Nucleolus and centrioles"], "Endosymbiotic origin – both have circular DNA and 70S ribosomes."),
  ],
  "cell-division": [
    (r) => {
      const n2 = pick(r, [46, 8, 14, 24, 48]);
      return num("easy", `A cell with ${n2} chromosomes (2n) divides by mitosis. Chromosome number in each daughter cell?`, n2, [n2 / 2, n2 * 2, n2 / 4], "", `Mitosis is equational – daughter cells keep 2n = ${n2}.`);
    },
    (r) => {
      const n2 = pick(r, [46, 8, 14, 24, 48]);
      return num("medium", `A cell with 2n = ${n2} undergoes meiosis. Chromosome number in each gamete?`, n2 / 2, [n2, n2 * 2, n2 / 4], "", `Meiosis halves the chromosome number: n = ${n2 / 2}.`);
    },
    fixed("medium", "Crossing over occurs during", "Pachytene of prophase I", ["Leptotene", "Metaphase II", "Anaphase I"], "Recombination nodules form during pachytene."),
    fixed("hard", "Synaptonemal complex dissolves during", "Diplotene", ["Zygotene", "Pachytene", "Diakinesis"], "In diplotene homologues separate except at chiasmata."),
  ],
  "mendelian-inheritance": [
    table("easy", [["Aa × Aa", "1/4"], ["Aa × aa", "1/2"], ["AA × aa", "0"], ["aa × aa", "1"]] as const, (p) => `In the cross ${p}, what fraction of offspring are homozygous recessive (aa)?`, (p, a) => `Punnett square for ${p} gives aa in ${a} of offspring.`),
    fixed("easy", "The phenotypic ratio of Mendel's monohybrid F₂ generation is", "3 : 1", ["1 : 2 : 1", "9 : 3 : 3 : 1", "1 : 1"], "Dominant : recessive = 3 : 1."),
    table("medium", [["aabb", "1/16"], ["AABB", "1/16"], ["A_B_ (both dominant traits)", "9/16"], ["AaBb", "1/4"]] as const, (p) => `In a dihybrid cross AaBb × AaBb, probability of ${p} offspring?`, (p, a) => `Multiply independent monohybrid probabilities: P(${p}) = ${a}.`),
    fixed("hard", "A test cross is performed to determine", "the genotype of an individual showing the dominant phenotype", ["the phenotype of the recessive parent", "the linkage between genes", "the number of alleles"], "Crossing with the homozygous recessive reveals hidden alleles."),
  ],
  "molecular-basis": [
    (r) => {
      const A = pick(r, [15, 20, 25, 30, 35]);
      return num("medium", `In a double-stranded DNA sample, adenine is ${A}%. Percentage of guanine?`, 50 - A, [A, 100 - A, 100 - 2 * A], "%", `A = T = ${A}% ⇒ G + C = ${100 - 2 * A}% ⇒ G = ${50 - A}%.`);
    },
    (r) => {
      const bases = ["A", "T", "G", "C"] as const;
      const comp: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
      const s = Array.from({ length: 6 }, () => pick(r, bases)).join("");
      const ans = s.split("").map((b) => comp[b]).join("");
      const rev = ans.split("").reverse().join("");
      const rna = s.replace(/T/g, "U");
      return { difficulty: "easy", text: `The complementary DNA strand of 5′-${s}-3′ (written 3′→5′) is`, answer: `3′-${ans}-5′`, distractors: [`3′-${s}-5′`, `3′-${rev}-5′`, `3′-${rna}-5′`].filter((x, i, a) => x !== `3′-${ans}-5′` && a.indexOf(x) === i).concat(["3′-GGGCCC-5′"]).slice(0, 3), explanation: "A pairs with T and G pairs with C, antiparallel." };
    },
    fixed("hard", "The enzyme that joins Okazaki fragments is", "DNA ligase", ["DNA polymerase III", "Helicase", "Primase"], "Ligase seals nicks between fragments on the lagging strand."),
    fixed("medium", "Which RNA carries amino acids to the ribosome?", "tRNA", ["mRNA", "rRNA", "snRNA"], "tRNA has an anticodon and an amino-acid attachment site."),
  ],
  digestion: [
    table("easy", [["Pepsin", "Proteins"], ["Salivary amylase", "Starch"], ["Lipase", "Fats"], ["Trypsin", "Proteins (peptides)"], ["Maltase", "Maltose"], ["Lactase", "Lactose"]] as const, (p) => `${p} acts on`, (p, a) => `${p} hydrolyses ${a.toLowerCase()}.`),
    fixed("medium", "Bile is produced by the", "liver", ["gall bladder", "pancreas", "duodenum"], "Bile is made in the liver and stored in the gall bladder."),
    fixed("hard", "Which hormone stimulates the pancreas to release bicarbonate?", "Secretin", ["Gastrin", "Cholecystokinin", "Insulin"], "Secretin from duodenal S-cells triggers bicarbonate-rich pancreatic juice."),
  ],
  circulation: [
    (r) => {
      const hr = pick(r, [60, 70, 72, 75, 80]), sv = pick(r, [60, 70, 80]);
      return num("medium", `A person's heart rate is ${hr} beats/min and stroke volume is ${sv} mL. Cardiac output?`, (hr * sv) / 1000, [hr * sv, (hr + sv) / 10, (hr * sv) / 100], "L/min", `CO = HR × SV = ${hr} × ${sv} mL = ${fmt((hr * sv) / 1000)} L/min.`);
    },
    table("easy", [["Right ventricle", "Pulmonary artery"], ["Left ventricle", "Aorta"], ["Right atrium", "Vena cava (receives from)"], ["Left atrium", "Pulmonary veins (receives from)"]] as const, (p) => `Which vessel is associated with the ${p.toLowerCase()}?`, (p, a) => `${p} ↔ ${a}.`),
    fixed("hard", "The pacemaker of the human heart is the", "Sino-atrial (SA) node", ["Atrio-ventricular (AV) node", "Bundle of His", "Purkinje fibres"], "The SA node generates the fastest intrinsic rhythm."),
  ],
  photosynthesis: [
    table("medium", [["Light reaction", "Thylakoid membranes"], ["Calvin cycle", "Stroma"], ["Photolysis of water", "Thylakoid lumen side of PS II"]] as const, (p) => `Where does the ${p.toLowerCase()} take place?`, (p, a) => `${p} occurs in the ${a.toLowerCase()}.`),
    fixed("easy", "The gas released during photosynthesis is", "Oxygen", ["Carbon dioxide", "Nitrogen", "Hydrogen"], "O₂ comes from the photolysis of water."),
    fixed("hard", "The first stable product of the C₄ pathway is", "Oxaloacetic acid (4C)", ["3-PGA (3C)", "RuBP (5C)", "Malic acid (4C)"], "PEP carboxylase fixes CO₂ into OAA in mesophyll cells."),
    fixed("medium", "Which pigment is the primary photosynthetic pigment?", "Chlorophyll a", ["Chlorophyll b", "Carotene", "Xanthophyll"], "Chlorophyll a forms the reaction centres."),
  ],
  "plant-transport": [
    table("easy", [["Xylem", "Water and minerals"], ["Phloem", "Food (sugars)"], ["Stomata", "Gas exchange"], ["Root hairs", "Water absorption"]] as const, (p) => `${p} is mainly responsible for`, (p, a) => `${p}: ${a.toLowerCase()}.`),
    fixed("medium", "Ascent of sap is best explained by", "Cohesion–tension theory", ["Root pressure alone", "Capillarity alone", "Pressure flow"], "Transpiration pull and water cohesion move sap upward."),
    fixed("hard", "Mass flow (pressure flow) hypothesis explains", "Translocation in phloem", ["Water uptake by roots", "Guttation", "Stomatal opening"], "Münch's hypothesis: turgor gradient from source to sink."),
  ],
};

/** Generate a deterministic pool of questions for a subtopic. */
export function generatePool(subtopicId: string, size: number, seed: number): QuestionRecord[] {
  const gens = G[subtopicId];
  if (!gens?.length) return [];
  const rng = mulberry32(seed ^ hashString(subtopicId));
  const out: QuestionRecord[] = [];
  const seenText = new Set<string>();
  let guard = 0;
  while (out.length < size && guard++ < size * 12) {
    const gi = guard <= gens.length ? guard - 1 : Math.floor(rng() * gens.length);
    const d = (gens[gi] as Gen)(rng);
    if (seenText.has(d.text) || d.distractors.length < 3) continue;
    seenText.add(d.text);
    out.push({
      id: `${subtopicId}-${hashString(d.text).toString(36)}`,
      subtopicId,
      difficulty: d.difficulty,
      text: d.text,
      options: [d.answer, d.distractors[0] as string, d.distractors[1] as string, d.distractors[2] as string],
      explanation: d.explanation,
      marks: 4,
    });
  }
  return out;
}
