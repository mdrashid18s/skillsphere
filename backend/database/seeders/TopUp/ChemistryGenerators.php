<?php

namespace Database\Seeders\TopUp;

use Database\Seeders\TopUp\GenHelper as G;

/** Generators for all 65 missing Chemistry subtopics (Class 11, 12, NEET, JEE, BITSAT). */
final class ChemistryGenerators
{
    /** @return array<string, callable(int): ?array> */
    public static function all(): array
    {
        $g = [];

        $moleStoich = G::mix(
            function () {
                $mols = [['H₂O', 18], ['CO₂', 44], ['CH₄', 16], ['NH₃', 17], ['H₂SO₄', 98], ['CaCO₃', 100], ['NaOH', 40], ['C₆H₁₂O₆', 180], ['NaCl', 58.5], ['HCl', 36.5]];
                $s = G::pick($mols);
                $n = G::r(2, 6);

                return G::num("Calculate the mass of {$n} moles of {$s[0]} (M = {$s[1]} g/mol):", $n * $s[1], [$s[1] / $n, $s[1] + $n, ($n + 1) * $s[1]], ' g', "Mass = moles × molar mass = {$n} × {$s[1]} = ".G::f($n * $s[1]).' g.', 'easy');
            },
            function () {
                $n = G::r(1, 5);
                $v = G::pick([0.5, 1.0, 2.0, 2.5]);

                return G::num("Find the molarity of a solution containing {$n} mole(s) of solute in {$v} L of solution:", round($n / $v, 2), [round($n * $v, 2), round($v / $n, 2), $n + $v], ' M', "M = n / V = {$n} / {$v} = ".G::f($n / $v).' M.', 'medium');
            },
            function () {
                $n = G::pick([0.5, 1, 2, 3, 4]);

                return G::num("At STP (22.4 L/mol), what volume does {$n} mole(s) of an ideal gas occupy?", $n * 22.4, [$n * 24, $n * 11.2, 22.4 / $n], ' L', 'V = n × 22.4 = '.G::f($n * 22.4).' L.', 'easy');
            },
        );

        $atomicQuantum = G::mix(
            function () {
                $n = G::r(1, 25);

                return G::num("What is the maximum number of electrons theoretically allowed in principal shell n = {$n}?", 2 * $n * $n, [$n * $n, 2 * $n, 4 * $n + 2], '', "Maximum electrons in shell n = 2n² = 2({$n})² = ".(2 * $n * $n).'.', 'easy');
            },
            function () {
                $n = G::r(2, 7);
                $l = G::r(0, $n - 1);

                return G::num("Find the number of radial (spherical) nodes in an orbital with n = {$n} and l = {$l}:", $n - $l - 1, [$n - $l, $l, $n - 1], ' nodes', "Radial nodes = n − l − 1 = {$n} − {$l} − 1 = ".($n - $l - 1).'.', 'medium');
            },
            function () {
                $z = G::r(1, 5);
                $n = G::r(1, 5);

                return G::num("For a hydrogen-like ion (Z = {$z}), find the Bohr energy Eₙ at level n = {$n}:", round(-13.6 * $z * $z / ($n * $n), 2), [round(13.6 * $z * $z / ($n * $n), 2), round(-13.6 * $z / $n, 2), -13.6], ' eV', 'Eₙ = −13.6 × Z² / n² = '.G::f(-13.6 * $z * $z / ($n * $n)).' eV.', 'hard');
            },
        );

        $bondingVsepr = G::mix(
            G::conceptBank('Hybridisation, VSEPR & MOT', [
                ['sp Hybridisation', 'Linear geometry with 180° bond angle (e.g., BeCl₂, C₂H₂, CO₂)', '50% s-character', 'easy'],
                ['sp² Hybridisation', 'Trigonal planar geometry with 120° bond angle (e.g., BF₃, C₂H₄)', '33.3% s-character', 'easy'],
                ['sp³ Hybridisation', 'Tetrahedral geometry with 109.5° ideal bond angle (e.g., CH₄, NH₄⁺)', '25% s-character', 'easy'],
                ['sp³d Hybridisation', 'Trigonal bipyramidal geometry (e.g., PCl₅)', 'Axial bonds longer than equatorial', 'medium'],
                ['sp³d² Hybridisation', 'Octahedral geometry with 90° angles (e.g., SF₆)', '6 equivalent σ-bonds', 'medium'],
                ['NH₃ Geometry', 'Trigonal pyramidal with ~107° bond angle due to 1 lone pair on N', 'sp³ hybridised', 'medium'],
                ['H₂O Geometry', 'Bent (V-shaped) with 104.5° angle due to 2 lone pairs on O', 'lp–lp > lp–bp > bp–bp repulsion', 'medium'],
                ['O₂ Paramagnetism', 'Two unpaired electrons in π*2p antibonding orbitals (Bond order = 2)', 'Explained by MOT, not VBT', 'hard'],
                ['N₂ Bond Order', '3 (triple bond: 1 σ and 2 π bonds; diamagnetic)', 'High bond dissociation enthalpy', 'easy'],
                ['Formal Charge Formula', 'Valence e⁻ − Non-bonding e⁻ − ½(Bonding e⁻)', 'Best Lewis structure minimizes formal charges', 'medium'],
                ['Fajan’s Rules', 'Smaller cation and larger anion favour higher covalent character in ionic bonds', 'Greater polarising power', 'hard'],
                ['Hydrogen Bonding in HF/H₂O/NH₃', 'Causes abnormally high boiling points compared to heavier hydrides', 'Strong intermolecular dipole attraction', 'easy'],
            ]),
            function () {
                $species = G::pick([['N₂', 3], ['O₂', 2], ['O₂⁺', 2.5], ['O₂⁻', 1.5], ['H₂', 1], ['He₂', 0], ['C₂', 2], ['B₂', 1]]);

                return G::num("According to Molecular Orbital Theory (MOT), what is the bond order of {$species[0]}?", $species[1], [$species[1] + 1, max(0, $species[1] - 1), $species[1] + 0.5], '', "Bond order = ½(N_b − N_a) = {$species[1]}.", 'medium', 1);
            }
        );

        $thermoChem = G::mix(
            function () {
                $dh = G::r(-80, 60);
                $t = G::pick([300, 400, 500]);
                $ds = G::r(10, 100) / 1000;
                $dg = round($dh - $t * $ds, 1);

                return G::num("Given ΔH = {$dh} kJ/mol, T = {$t} K, ΔS = ".G::f($ds * 1000).' J/(mol·K), find ΔG (in kJ/mol):', $dg, [round($dh + $t * $ds, 1), $dh, round($t * $ds, 1)], ' kJ/mol', "ΔG = ΔH − TΔS = {$dh} − ({$t}×{$ds}) = ".G::f($dg, 1).' kJ/mol.', 'medium', 1);
            },
            function () {
                $dn = G::pick([-2, -1, 1, 2]);
                $t = 300;

                return G::q("For a gaseous reaction at {$t} K with Δn_g = {$dn}, ΔH − ΔU equals:", ($dn * $t).'R', [(-$dn * $t).'R', "{$dn}R", '0'], "ΔH − ΔU = Δn_g·RT = {$dn}({$t})R.", 'hard');
            },
            G::conceptBank('Chemical Thermodynamics', [
                ['Spontaneous Process Condition', 'ΔG < 0 at constant temperature and pressure', 'Total entropy ΔS_total > 0', 'easy'],
                ['Hess’s Law of Constant Heat Summation', 'Total enthalpy change depends only on initial and final states, not the path', 'Enthalpy is a state function', 'easy'],
                ['Exothermic Reaction', 'ΔH < 0 (heat is released to surroundings)', 'Products have lower enthalpy than reactants', 'easy'],
                ['Standard Molar Enthalpy of Formation (ΔfH°)', 'Zero for elements in their standard reference states (e.g. O₂(g), C(graphite))', 'Reference baseline', 'medium'],
            ])
        );

        $equilibrium = G::mix(
            function () {
                $ph = G::r(1, 13);

                return G::num("At 25°C, if the pH of an aqueous solution is {$ph}, what is its pOH?", 14 - $ph, [$ph, 7 - $ph, 14 + $ph], '', "pH + pOH = 14 ⇒ pOH = 14 − {$ph} = ".(14 - $ph).'.', 'easy');
            },
            function () {
                $exp = G::r(1, 6);

                return G::num("What is the pH of a 10⁻{$exp} M HCl solution (at 25°C)?", $exp, [14 - $exp, $exp + 1, 7], '', "pH = −log₁₀[H⁺] = −log₁₀(10⁻{$exp}) = {$exp}.", 'easy');
            },
            function () {
                $exp = G::r(1, 6);

                return G::num("What is the pH of a 10⁻{$exp} M NaOH solution (at 25°C)?", 14 - $exp, [$exp, 7, 14 + $exp], '', "pOH = {$exp} ⇒ pH = 14 − {$exp} = ".(14 - $exp).'.', 'medium');
            },
            function () {
                $pka = G::pick([3.75, 4.20, 4.74, 5.20, 6.35, 7.21, 9.25]);
                $ratio = G::pick([0.1, 1, 10, 100]);
                $shift = $ratio === 0.1 ? -1 : ($ratio === 1 ? 0 : ($ratio === 10 ? 1 : 2));
                $ph = round($pka + $shift, 2);

                return G::num("Using Henderson–Hasselbalch equation for a buffer with pKₐ = {$pka} and [Salt]/[Acid] = {$ratio}, find pH:", $ph, [round($pka - $shift - 1, 2), round(14 - $ph, 2), round($pka + 3, 2)], '', "pH = pKₐ + log({$ratio}) = {$pka} + ({$shift}) = {$ph}.", 'hard');
            },
            G::conceptBank('Equilibrium & Le Chatelier', [
                ["Le Chatelier's Principle (Pressure)", 'Increasing pressure shifts equilibrium toward the side with fewer gas moles', 'No shift if Δn_g = 0', 'medium'],
                ['Solubility Product Ksp for AgCl', 'Ksp = s² where s is molar solubility in pure water', '1:1 electrolyte', 'easy'],
                ['Common Ion Effect', 'Adding a common ion suppresses the degree of ionisation and lowers solubility', 'Shifts dissociation backward', 'medium'],
                ['Kp and Kc Relation', 'Kp = Kc(RT)^(Δn_g)', 'Kp = Kc when Δn_g = 0', 'easy'],
            ])
        );

        $kinetics = G::mix(
            function () {
                $tHalf = G::r(5, 40);
                $n = G::r(2, 4);

                return G::num("A first-order reaction has half-life {$tHalf} min. How long for 100 g to decay to ".(100 / (2 ** $n)).' g?', $n * $tHalf, [$tHalf, ($n + 1) * $tHalf, $n * $tHalf / 2], ' min', "{$n} half-lives needed ⇒ {$n} × {$tHalf} = ".($n * $tHalf).' min.', 'medium');
            },
            function () {
                $k = G::pick([0.0693, 0.00693, 0.693]);

                return G::num("A first-order reaction has k = {$k} s⁻¹. Find its half-life t₁/₂:", 0.693 / $k, [0.693 * $k, 1 / $k, 2 / $k], ' s', 't₁/₂ = 0.693/k = '.G::f(0.693 / $k).' s.', 'easy');
            },
            G::conceptBank('Chemical Kinetics', [
                ['Zero-order Rate Unit', 'mol L⁻¹ s⁻¹ (t₁/₂ = [R]₀ / 2k)', 'Rate independent of concentration', 'easy'],
                ['First-order Rate Unit', 's⁻¹ (half-life t₁/₂ = 0.693/k is independent of [R]₀)', 'Radioactive decay follows 1st order', 'easy'],
                ['Arrhenius Equation', 'k = A·e^(−Eₐ/RT)', 'Rate constant rises exponentially with T', 'medium'],
                ['Effect of Catalyst', 'Lowers activation energy Eₐ without changing ΔH or equilibrium constant K', 'Speeds up both forward and reverse equally', 'easy'],
            ])
        );

        $solutionsElectro = G::mix(
            function () {
                $salts = [['NaCl', 2], ['CaCl₂', 3], ['Al₂(SO₄)₃', 5], ['K₄[Fe(CN)₆]', 5], ['Glucose / Urea', 1], ['MgSO₄', 2], ['BaCl₂', 3], ['AlCl₃', 4]];
                $s = G::pick($salts);

                return G::num("Assuming 100% dissociation in dilute solution, what is the van't Hoff factor i for {$s[0]}?", $s[1], [$s[1] + 1, max(1, $s[1] - 1), 6], '', "{$s[0]} dissociates into {$s[1]} particle(s)/ion(s), so i = {$s[1]}.", 'easy');
            },
            function () {
                $ec = G::pick([0.34, 0.77, 0.80, 1.36, 1.50]);
                $ea = G::pick([-0.25, -0.44, -0.76, -1.66, -2.37]);

                return G::num("Find E°_cell if E°_cathode = +{$ec} V and E°_anode = {$ea} V:", round($ec - $ea, 2), [round($ec + $ea, 2), round($ea - $ec, 2), $ec], ' V', "E°_cell = E°_cathode − E°_anode = {$ec} − ({$ea}) = ".G::f($ec - $ea).' V.', 'medium');
            },
            function () {
                $i = G::r(2, 12);
                $t = G::r(10, 60);

                return G::num("A steady current of {$i} A passes through an electrolytic cell for {$t} s. Total charge passed is:", $i * $t, [$i + $t, round($t / $i, 2), 2 * $i * $t], ' C', "Q = I × t = {$i} × {$t} = ".($i * $t).' C.', 'easy');
            },
            G::conceptBank('Solutions & Electrochemistry', [
                ["Raoult's Law", 'Partial vapour pressure of a volatile component is proportional to its mole fraction (pᵢ = pᵢ°χᵢ)', 'Obeyed by ideal solutions', 'easy'],
                ['Positive Deviation Azeotrope', 'Minimum-boiling azeotrope (e.g., Ethanol + Water); ΔH_mix > 0, ΔV_mix > 0', 'Weaker A–B attractions', 'hard'],
                ['Colligative Properties', 'Depend purely on the number of solute particles, not their chemical identity', 'RLVP, ΔTb, ΔTf, Osmotic pressure', 'easy'],
                ["Kohlrausch's Law", 'Λ°ₘ = ν₊λ°₊ + ν₋λ°₋ (limiting molar conductivity is sum of ionic conductivities)', 'Used for weak electrolytes', 'medium'],
                ['Nernst Equation at 298 K', 'E = E° − (0.0591/n) log₁₀ Q', 'Links cell potential to concentration', 'medium'],
                ['Faraday’s First Law', 'Mass deposited m = Z·I·t = (M·I·t)/(n·F)', '1 F ≈ 96,500 C/mol', 'easy'],
            ])
        );

        $inorganicCoord = G::mix(
            G::conceptBank('Inorganic & Coordination Chemistry', [
                ['Werner’s Primary Valency', 'Corresponds to oxidation state of central metal; ionisable and non-directional', 'Satisfied by negative ions', 'easy'],
                ['Werner’s Secondary Valency', 'Corresponds to coordination number; non-ionisable and directional (gives geometry)', 'Defines shape of complex', 'easy'],
                ['Strong-Field Ligands (Spectrochemical Series)', 'CO, CN⁻ > NO₂⁻ > en > NH₃ (cause large Δ₀ and low-spin pairing)', 'High crystal field splitting', 'medium'],
                ['Weak-Field Ligands', 'I⁻ < Br⁻ < Cl⁻ < F⁻ < OH⁻ < H₂O (small Δ₀, generally high-spin)', 'Low splitting energy', 'medium'],
                ['Jahn–Teller Distortion', 'Unsymmetrical filling of e_g orbitals (e.g. d⁹ Cu²⁺, high-spin d⁴) elongates/compresses axial bonds', 'Seen strongly in Cu(II) octahedral', 'hard'],
                ['Metal Carbonyl Synergic Bonding', 'σ-donation from CO to metal + π-backbonding from filled metal d-orbitals to CO π*', 'Strengthens M–C bond, weakens C≡O', 'hard'],
                ['Zeolite / Silicate Basic Unit', 'SiO₄⁴⁻ tetrahedron sharing oxygen corners in 1D, 2D or 3D', 'Pyrosilicate = Si₂O₇⁶⁻', 'medium'],
                ['Diborane (B₂H₆) Structure', 'Contains four terminal 2c-2e B–H bonds and two bridging 3c-2e banana B–H–B bonds', 'Electron-deficient molecule', 'hard'],
                ['XeF₂ / XeF₄ Shapes', 'XeF₂ is linear (sp³d, 3 lp); XeF₄ is square planar (sp³d², 2 lp)', 'Noble gas fluorides', 'medium'],
                ['Lanthanide Contraction', 'Steady decrease in atomic/ionic radii across 4f series due to poor shielding by 4f electrons', 'Makes Zr and Hf nearly identical in size', 'medium'],
                ['KMnO₄ Oxidising Action (Acidic)', 'MnO₄⁻ (purple, +7) reduces to Mn²⁺ (colourless, +2), n-factor = 5', 'Strong oxidising agent', 'easy'],
                ['Linkage Isomerism', 'Shown by ambidentate ligands like NO₂⁻, SCN⁻, CN⁻', 'Two possible donor atoms', 'easy'],
                ['Optical Isomerism in [Co(en)₃]³⁺', 'Non-superimposable mirror images (d and l forms) due to absence of plane of symmetry', 'Chiral octahedral chelate', 'hard'],
                ['Periodic Trend: Electronegativity', 'Increases across a period and decreases down a group; Fluorine is highest (4.0)', 'Pauling scale', 'easy'],
                ['Electron Gain Enthalpy Peak', 'Chlorine has more negative electron gain enthalpy than Fluorine due to compact 2p repulsion in F', 'Cl > F > Br > I', 'hard'],
            ]),
            function () {
                $complexes = [
                    ['[Fe(CN)₆]⁴⁻', 2], ['[Fe(CN)₆]³⁻', 3], ['[Cu(NH₃)₄]²⁺', 2], ['[Ni(CO)₄]', 0],
                    ['[Co(NH₃)₆]³⁺', 3], ['[PtCl₄]²⁻', 2], ['[Ag(NH₃)₂]⁺', 1], ['[Cr(H₂O)₆]³⁺', 3],
                ];
                $c = G::pick($complexes);

                return G::num("What is the oxidation state of the central metal atom in {$c[0]}?", $c[1], [$c[1] + 1, $c[1] + 2, max(0, $c[1] - 1)], '', "Sum of oxidation numbers equals complex charge ⇒ +{$c[1]}.", 'easy');
            }
        );

        $organic = G::mix(
            G::conceptBank('Organic Chemistry & Mechanisms', [
                ['Carbocation Stability Order', '3° > 2° > 1° > CH₃⁺ (stabilised by +I and hyperconjugation)', 'Resonance stabilises allylic/benzylic even more', 'easy'],
                ['Carbanion Stability Order', 'CH₃⁻ > 1° > 2° > 3° (destabilised by electron-donating +I groups)', 'Stabilised by −I and −M groups', 'medium'],
                ['SN1 Reaction', 'Two-step unimolecular mechanism via planar carbocation; leads to racemisation (Rate = k[RX])', 'Favoured by 3° halides & polar protic solvents', 'medium'],
                ['SN2 Reaction', 'Single-step bimolecular backside attack; leads to 100% Walden inversion (Rate = k[RX][Nu⁻])', 'Favoured by 1° halides & polar aprotic solvents', 'medium'],
                ["Markovnikov's Rule", 'In HX addition to an unsymmetrical alkene, H⁺ attaches to the carbon with more hydrogens', 'Proceeds via more stable carbocation', 'easy'],
                ['Peroxide Effect (Kharasch)', 'HBr + R₂O₂ gives anti-Markovnikov addition via a free-radical mechanism', 'Works only with HBr, not HCl or HI', 'hard'],
                ['Aldol Condensation', 'Aldehydes/ketones having α-hydrogen react with dilute NaOH to form β-hydroxy carbonyls', 'Dehydrates to α,β-unsaturated carbonyl', 'medium'],
                ['Cannizzaro Reaction', 'Aldehydes WITHOUT α-hydrogen (e.g. HCHO, PhCHO) disproportionate in conc. NaOH to alcohol + acid salt', 'Self redox reaction', 'medium'],
                ["Kolbe's Reaction", 'Sodium phenoxide + CO₂ (400 K, 4–7 atm) followed by H⁺ yields salicylic acid', 'Ortho-hydroxybenzoic acid', 'hard'],
                ['Reimer–Tiemann Reaction', 'Phenol + CHCl₃ + aq. NaOH gives salicylaldehyde (via :CCl₂ carbene intermediate)', 'Introduces –CHO at ortho position', 'hard'],
                ['Carbylamine Test (Isocyanide Test)', 'Primary amines (1°) heated with CHCl₃ + alc. KOH give foul-smelling isocyanides', 'Distinguishes 1° from 2° and 3° amines', 'medium'],
                ['Gabriel Phthalimide Synthesis', 'Produces pure primary aliphatic amines (cannot make aniline)', 'Aryl halides resist nucleophilic attack', 'hard'],
                ['Hoffmann Bromamide Degradation', 'RCONH₂ + Br₂ + 4NaOH → RNH₂ (primary amine with ONE carbon less)', 'Step-down reaction', 'medium'],
                ['Sandmeyer Reaction', 'ArN₂⁺Cl⁻ + CuCl/HCl → ArCl (or CuBr/HBr → ArBr)', 'Uses Cu(I) salts', 'easy'],
                ['Friedel–Crafts Alkylation', 'Benzene + RCl / anhydrous AlCl₃ gives alkylbenzene via carbocation electrophile', 'Fails on strongly deactivated nitrobenzene', 'medium'],
                ['Pinacol–Pinacolone Rearrangement', 'Acid-catalysed dehydration of 1,2-diols with 1,2-alkyl/aryl shift to form a ketone', 'Driven by carbocation stability', 'hard'],
                ['Beckmann Rearrangement', 'Ketoxime treated with acid (H₂SO₄/PCl₅) converts into an N-substituted amide', 'Group anti to –OH migrates', 'hard'],
                ['Enantiomers', 'Non-superimposable mirror-image stereoisomers that rotate plane-polarised light equally in opposite directions', 'Racemic mix is optically inactive', 'easy'],
                ['Diastereomers', 'Stereoisomers that are NOT mirror images of each other (e.g., cis/trans isomers)', 'Different physical properties', 'medium'],
                ['Glucose + Tollens Reagent', 'Gives silver mirror, showing presence of aldehyde group', 'Glucose is a reducing sugar', 'easy'],
                ['Peptide Bond Linkage', 'An amide bond (–CO–NH–) formed between α-amino acids by loss of H₂O', 'Links amino acids into proteins', 'easy'],
                ['DNA vs RNA Sugars & Bases', 'DNA has deoxyribose + A,T,G,C; RNA has ribose + A,U,G,C', 'Uracil replaces Thymine in RNA', 'easy'],
            ]),
            function () {
                $chiral = G::pick([['CH₃CH(OH)COOH (Lactic acid)', 1], ['CH₃CH₂CH(CH₃)CH₂OH', 1], ['Tartaric acid HOOC(CHOH)₂COOH', 2], ['CH₃CH₂CH₂OH (1-propanol)', 0], ['2-bromobutane', 1], ['Glucose (open chain)', 4]]);

                return G::num("How many chiral carbon centres does {$chiral[0]} possess?", $chiral[1], [$chiral[1] + 1, $chiral[1] + 2, max(0, $chiral[1] - 1)], '', "Count carbons attached to 4 different groups: {$chiral[1]}.", 'medium');
            }
        );

        $map = [
            'Aufbau Principle, Hunds Rule & Pauli Exclusion Principle' => $atomicQuantum,
            'Bohr Atomic Model, Quantum Numbers & Electronic Configuration' => $atomicQuantum,
            'Atomic Spectra & Quantum Numbers' => $atomicQuantum,
            'Hybridisation (sp, sp², sp³, sp³d) & Molecular Orbital Theory' => $bondingVsepr,
            'Lewis Structures, Formal Charge & VSEPR Geometry' => $bondingVsepr,
            'Chemical Bonding & Hybridisation Geometry' => $bondingVsepr,
            'Chemical Bonding & Molecular Orbital Theory (MOT)' => $bondingVsepr,
            'Chemical Bonding, Periodic Trends & Coordination Compounds' => G::mix($bondingVsepr, $inorganicCoord),
            'Mole Concept & Stoichiometry' => $moleStoich,
            'Stoichiometry & Solutions Rapid Calculation' => G::mix($moleStoich, $solutionsElectro),
            'Gaseous State & Thermodynamics Calculations' => $thermoChem,
            'Van der Waals Real Gas Equation & Critical Constants' => $thermoChem,
            'Thermodynamics & Thermochemistry' => $thermoChem,
            'First Law of Thermodynamics, Enthalpy & Hesss Law' => $thermoChem,
            'Entropy, Gibbs Free Energy & Criteria for Spontaneity' => $thermoChem,
            'Clapeyron-Clausius & Thermodynamics of Mixing' => $thermoChem,
            'Chemical & Ionic Equilibrium' => $equilibrium,
            'Chemical & Ionic Equilibrium Constants' => $equilibrium,
            'Le Chateliers Principle & Equilibrium Constant (Kp, Kc)' => $equilibrium,
            'pH of Buffer Solutions, Solubility Product (Ksp) & Common Ion Effect' => $equilibrium,
            'Chemical Kinetics & Collision Theory' => $kinetics,
            'Chemical Kinetics & Rate Laws' => $kinetics,
            'Chemical Kinetics: Order, Molecularity & Arrhenius Equation' => $kinetics,
            'Kinetics of Parallel, Opposing & Consecutive Reactions' => $kinetics,
            'Colligative Properties & Vant Hoff Factor' => $solutionsElectro,
            'Raoults Law, Ideal/Non-Ideal Solutions & Azeotropes' => $solutionsElectro,
            'Solutions, Colligative Properties & Electrochemistry' => $solutionsElectro,
            'Electrochemistry & Galvanic Cells' => $solutionsElectro,
            'Nernst Equation & Standard Electrode Potentials' => $solutionsElectro,
            'Kohlrauschs Law & Molar Conductivity at Infinite Dilution' => $solutionsElectro,
            'Debye-Huckel Theory & Ionic Strength' => $solutionsElectro,
            'Periodic Table & Periodic Properties' => $inorganicCoord,
            'p-Block & d-Block Transition Elements' => $inorganicCoord,
            'Representative Elements (p-Block Chemistry)' => $inorganicCoord,
            'Transition Elements & Qualitative Inorganic Analysis' => $inorganicCoord,
            'Transition Metals: Electronic Configuration, Oxidation States & Color' => $inorganicCoord,
            'Boranes, Silicates & Noble Gas Fluorides Chemistry' => $inorganicCoord,
            'Werners Theory & IUPAC Nomenclature of Coordination Complexes' => $inorganicCoord,
            'Isomerism in Coordination Compounds (Geometric & Optical)' => $inorganicCoord,
            'Valence Bond Theory & Crystal Field Theory (Octahedral/Tetrahedral)' => $inorganicCoord,
            'Coordination Chemistry: Isomerism & Crystal Field Splitting' => $inorganicCoord,
            'Coordination Compounds & Ligand Field Theory' => $inorganicCoord,
            'Jahn-Teller Distortion & Spectrochemical Series' => $inorganicCoord,
            'Organometallic Compounds & Synergic Bonding' => $inorganicCoord,
            'IUPAC Nomenclature, Resonance & Inductive/Electromeric Effects' => $organic,
            'GOC: Resonance, Hyperconjugation & Stability' => $organic,
            'Hyperconjugation & Stability of Carbocations/Carbanions' => $organic,
            'Reaction Intermediates: Carbocations & Radicals' => $organic,
            'Reaction Mechanisms: Nucleophilic & Electrophilic Substitution' => $organic,
            'Isomerism: Structural, Geometrical & Optical (Chirality)' => $organic,
            'Stereochemistry: Enantiomers, Diastereomers & R/S Configuration' => $organic,
            'Alkanes, Alkenes & Alkynes: Markovnikovs Rule & Ozonolysis' => $organic,
            'Aromatic Hydrocarbons: Electrophilic Aromatic Substitution (Friedel-Crafts)' => $organic,
            'Haloalkanes & Haloarenes: SN1 vs SN2 Mechanisms' => $organic,
            'Alcohols, Phenols & Ethers: Kolbes Reaction & Reimer-Tiemann' => $organic,
            'Aldehydes, Ketones & Carboxylic Acids: Aldol & Cannizzaro' => $organic,
            'Oxygen Containing Functional Groups (Alcohols, Aldehydes, Acids)' => $organic,
            'Amines: Gabriel Phthalimide Synthesis & Carbylamine Test' => $organic,
            'Amines, Diazonium Salts & Biomolecules' => $organic,
            'Named Reactions: Aldol, Cannizzaro, Hoffmann & Sandmeyer' => $organic,
            'Multi-Step Organic Synthesis & Retrosynthetic Analysis' => $organic,
            'Pericyclic Reactions & Rearrangements (Pinacol, Beckmann)' => $organic,
            'Organic Reactions & Functional Group Conversions' => $organic,
            'Biomolecules: Glucose Structure, Peptides, DNA & RNA' => $organic,
            'Polymers, Biomolecules & Practical Organic Chemistry' => $organic,
        ];

        foreach ($map as $subtopic => $gen) {
            $g["Chemistry|{$subtopic}"] = $gen;
        }

        return $g;
    }
}
