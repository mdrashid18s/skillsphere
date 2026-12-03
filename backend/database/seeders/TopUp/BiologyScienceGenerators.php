<?php

namespace Database\Seeders\TopUp;

use Database\Seeders\TopUp\GenHelper as G;

/** Generators for all 38 missing Biology + 38 missing Science subtopics (76 pairs total). */
final class BiologyScienceGenerators
{
    /** @return array<string, callable(int): ?array> */
    public static function all(): array
    {
        $g = [];

        $cellBio = G::mix(
            G::conceptBank('Cell Biology & Biomolecules', [
                ['Mitochondria', 'Double-membrane organelle where aerobic respiration produces ATP', 'Powerhouse of the cell', 'easy'],
                ['Chloroplast', 'Plastid containing chlorophyll for photosynthesis in plants and algae', 'Site of light reaction & Calvin cycle', 'easy'],
                ['Ribosome', 'Non-membrane organelle made of rRNA and protein that translates mRNA', '70S in prokaryotes, 80S in eukaryotes', 'easy'],
                ['Lysosome', 'Acidic vesicle packed with hydrolytic enzymes for intracellular digestion', 'Suicidal bag of the cell', 'easy'],
                ['Golgi Apparatus', 'Stack of cisternae that modifies, sorts and packages proteins/lipids', 'Forms glycoproteins and glycolipids', 'easy'],
                ['Rough Endoplasmic Reticulum', 'Studded with 80S ribosomes for synthesis and folding of secretory proteins', 'Continuous with outer nuclear membrane', 'medium'],
                ['Smooth Endoplasmic Reticulum', 'Lacks ribosomes; synthesises lipids, steroids and detoxifies drugs', 'Rich in liver & steroidogenic cells', 'medium'],
                ['Prokaryotic Cell', 'Lacks a membrane-bound nucleus and membrane-bound organelles; has 70S ribosomes', 'Example: Bacteria & Cyanobacteria', 'easy'],
                ['Eukaryotic Cell', 'Possesses a true membrane-enclosed nucleus and organelles like ER, Golgi & mitochondria', 'Linear DNA with histones', 'easy'],
                ['S-Phase of Interphase', 'Stage of cell cycle when DNA replicates and centrosome duplicates (2C → 4C)', 'Chromosome number stays 2n', 'medium'],
                ['Mitosis (Equational Division)', 'Produces two genetically identical diploid daughter cells for growth and repair', 'Maintains chromosome count', 'easy'],
                ['Meiosis (Reductional Division)', 'Produces four haploid gametes with crossing over in Pachytene of Prophase I', 'Essential for sexual reproduction', 'medium'],
                ['Crossing Over (Recombination)', 'Exchange of genetic segments between non-sister chromatids mediated by recombinase', 'Occurs at Pachytene stage', 'hard'],
                ['Fluid Mosaic Model', 'Phospholipid bilayer with embedded integral and peripheral proteins (Singer & Nicolson)', 'Quasi-fluid lipid enables lateral protein movement', 'medium'],
                ['Peptide Bond', 'Covalent bond linking amino group of one amino acid to carboxyl group of next', 'Primary structure of proteins', 'easy'],
                ['Competitive Enzyme Inhibition', 'Inhibitor closely resembles substrate and competes for the active site (e.g. malonate vs succinate)', 'Increases Km without changing Vmax', 'hard'],
                ['Parenchyma Tissue', 'Living thin-walled plant cells performing photosynthesis, storage and secretion', 'Most abundant simple plant tissue', 'easy'],
                ['Xylem Vessels & Tracheids', 'Lignified dead cells conducting water and minerals upwards from roots', 'Unidirectional water transport', 'easy'],
                ['Phloem Sieve Tubes', 'Living enucleated cells assisted by companion cells to translocate sucrose', 'Bidirectional food transport', 'medium'],
                ['Epithelial Tissue', 'Tightly packed sheet covering body surfaces and lining cavities with basement membrane', 'Protection, secretion & absorption', 'easy'],
                ['Nervous Tissue (Neuron)', 'Excitable cells with dendrites, cell body and axon for rapid impulse conduction', 'Myelin sheath speeds saltatory conduction', 'medium'],
            ]),
            function () {
                $n = G::r(4, 24) * 2;

                return G::num("A diploid organism has 2n = {$n} chromosomes. How many chromosomes are in its gametes after meiosis?", intdiv($n, 2), [$n, 2 * $n, intdiv($n, 4) ?: 2], '', "Meiosis halves the chromosome count: n = {$n}/2 = ".intdiv($n, 2).'.', 'easy');
            },
            function () {
                $n = G::r(2, 6);

                return G::num("Starting from 1 diploid cell, how many cells are formed after {$n} rounds of mitotic division?", 2 ** $n, [2 * $n, 4 ** $n, $n + 1], ' cells', "Each mitosis doubles the cell count: 2^{$n} = ".(2 ** $n).'.', 'medium');
            }
        );

        $plantPhys = G::mix(
            G::conceptBank('Plant Physiology & Growth', [
                ['Light Reaction', 'Occurs in thylakoid membranes; splits water, releases O₂ and generates ATP + NADPH', 'Photochemical phase', 'easy'],
                ['Calvin Cycle (C3 Pathway)', 'Occurs in stroma; RuBisCO fixes CO₂ onto RuBP forming 3-PGA', 'First stable product is 3-carbon PGA', 'medium'],
                ['Hatch–Slack Pathway (C4)', 'Uses PEP carboxylase in mesophyll cells to form 4-carbon OAA; suppresses photorespiration', 'Kranz anatomy in maize/sugarcane', 'hard'],
                ['Glycolysis (EMP Pathway)', 'Occurs in cytoplasm; breaks glucose (6C) into two pyruvate (3C) yielding net 2 ATP + 2 NADH', 'Common to aerobic & anaerobic respiration', 'medium'],
                ['Krebs Cycle (TCA Cycle)', 'Occurs in mitochondrial matrix; oxidises acetyl-CoA releasing CO₂, NADH and FADH₂', 'Generates 2 GTP/ATP per glucose', 'medium'],
                ['Electron Transport Chain (ETC)', 'Inner mitochondrial membrane; O₂ acts as final electron acceptor forming H₂O', 'Oxidative phosphorylation', 'hard'],
                ['Auxin (IAA)', 'Promotes cell elongation, apical dominance, rooting in stem cuttings and parthenocarpy', 'Synthesised at shoot apices', 'easy'],
                ['Gibberellins (GA₃)', 'Promotes internode elongation (bolting), breaks seed dormancy and increases sugarcane yield', 'Delays senescence', 'medium'],
                ['Cytokinins', 'Promotes cell division, delays leaf senescence and overcomes apical dominance', 'High ratio favours shoot formation', 'medium'],
                ['Abscisic Acid (ABA)', 'Stress hormone that closes stomata during drought and induces seed dormancy', 'Growth inhibitor', 'easy'],
                ['Ethylene', 'Gaseous plant hormone that promotes fruit ripening and senescence', 'Breaks bud/seed dormancy in peanut', 'easy'],
                ['Nitrogen Fixation (Rhizobium)', 'Symbiotic conversion of atmospheric N₂ to NH₃ using nitrogenase inside root nodules', 'Protected from O₂ by leghaemoglobin', 'medium'],
                ['Photoperiodism', 'Flowering response of plants to relative lengths of light and dark periods', 'Perceived by leaves via phytochrome', 'medium'],
                ['Respiratory Quotient (RQ) of Glucose', '1.0 (6 CO₂ released / 6 O₂ consumed)', 'RQ < 1 for fats/proteins', 'hard'],
                ['Vernalisation', 'Promotion of flowering by exposure to prolonged cold temperatures', 'Seen in winter wheat varieties', 'hard'],
            ]),
            function () {
                $g = G::r(1, 5);

                return G::num("Fixing 1 glucose molecule in the Calvin cycle uses 18 ATP. How many ATP are used to fix {$g} glucose molecule(s)?", 18 * $g, [12 * $g, 6 * $g, 36 * $g], ' ATP', "18 × {$g} = ".(18 * $g).' ATP.', 'medium');
            }
        );

        $humanPhys = G::mix(
            G::conceptBank('Human Physiology & Organ Systems', [
                ['Tidal Volume (TV)', 'Air inspired or expired during normal quiet breathing (~500 mL)', 'Minute volume ≈ 6000–8000 mL', 'easy'],
                ['Vital Capacity (VC)', 'Maximum air breathed out after deepest inspiration (TV + IRV + ERV ≈ 3.5–4.5 L)', 'Excludes residual volume', 'medium'],
                ['Bohr Effect', 'Higher CO₂ / lower pH shifts the oxygen-haemoglobin dissociation curve to the right, unloading O₂ in tissues', 'Promotes O₂ release in active tissues', 'hard'],
                ['SA Node (Sinoatrial Node)', 'Natural pacemaker in upper right atrium generating ~70–75 action potentials/min', 'Initiates cardiac contraction', 'easy'],
                ['ECG P-Wave', 'Represents electrical excitation (depolarisation) of both atria', 'QRS = ventricular depolarisation; T = repolarisation', 'medium'],
                ['Double Circulation', 'Blood passes through the heart twice per complete circuit (pulmonary + systemic)', 'Prevents mixing of oxygenated & deoxygenated blood', 'easy'],
                ['Pepsin & HCl in Stomach', 'HCl activates pepsinogen into pepsin, which hydrolyses proteins into peptones/proteoses', 'Optimal pH ≈ 1.8', 'easy'],
                ['Bile Salts', 'Produced by liver and stored in gall bladder; emulsifies fats and activates lipases', 'Contains no digestive enzymes', 'easy'],
                ['Glomerular Filtration Rate (GFR)', '~125 mL/min (~180 L/day) filtered across Bowman’s capsule', '99% of filtrate is reabsorbed', 'medium'],
                ['Counter-Current Mechanism', 'Loop of Henle & vasa recta concentrate urine by maintaining medullary osmolarity gradient (300 to 1200 mOsm/L)', 'Conserves body water', 'hard'],
                ['Sliding Filament Theory', 'Thin actin filaments slide over thick myosin filaments using ATP hydrolysis during muscle contraction', 'Ca²⁺ binds troponin to expose myosin-binding sites', 'medium'],
                ['Synaptic Transmission', 'Arrival of action potential triggers Ca²⁺ influx and neurotransmitter release across synaptic cleft', 'Acetylcholine at neuromuscular junction', 'hard'],
                ['Insulin vs Glucagon', 'Insulin lowers blood glucose (hypoglycaemic); glucagon raises it (hyperglycaemic)', 'Secreted by β and α cells of pancreas', 'easy'],
                ['ADH (Vasopressin)', 'Increases water reabsorption in DCT and collecting duct, preventing diuresis', 'Deficiency causes diabetes insipidus', 'medium'],
                ['Bicarbonate CO₂ Transport', 'About 70% of CO₂ in blood is carried as HCO₃⁻ ions catalysed by carbonic anhydrase', 'Chloride shift (Hamburger phenomenon)', 'hard'],
            ]),
            function () {
                $hr = G::r(65, 85);
                $sv = G::pick([60, 70, 80]);

                return G::num("If heart rate is {$hr} bpm and stroke volume is {$sv} mL, find cardiac output in L/min:", round($hr * $sv / 1000, 2), [round($hr * $sv / 100, 2), round(($hr + $sv) / 50, 2), round($hr * $sv, 0)], ' L/min', "CO = HR × SV = {$hr} × {$sv} = ".($hr * $sv).' mL/min = '.G::f($hr * $sv / 1000).' L/min.', 'medium');
            }
        );

        $reproHealth = G::mix(
            G::conceptBank('Reproduction, Immunity & Health', [
                ['Double Fertilisation in Angiosperms', 'Syngamy (egg + male gamete → 2n zygote) + Triple fusion (2 polar nuclei + male gamete → 3n PEN)', 'Unique to flowering plants', 'easy'],
                ['Microsporogenesis', 'Meiotic formation of four haploid microspores (pollen) from a microspore mother cell', 'Inside anther pollen sacs', 'medium'],
                ['Spermatogenesis vs Oogenesis', '1 primary spermatocyte gives 4 sperms; 1 primary oocyte gives 1 ovum + polar bodies', 'Begins at puberty in males, embryonic stage in females', 'medium'],
                ['LH Surge & Ovulation', 'Sharp peak of Luteinising Hormone around day 14 ruptures Graafian follicle to release secondary oocyte', 'Triggers corpus luteum formation', 'medium'],
                ['Corpus Luteum', 'Secretes large amounts of progesterone to maintain thick uterine endometrium', 'Degenerates if no fertilisation occurs', 'easy'],
                ['Placenta Hormones', 'Produces hCG, hPL, oestrogen and progesterone to support pregnancy', 'Also transports O₂/nutrients and wastes', 'medium'],
                ['IgG & IgA Antibodies', 'IgG crosses the placenta for foetal passive immunity; IgA is abundant in colostrum (breast milk)', 'IgE mediates allergic reactions', 'hard'],
                ['HIV / AIDS Mechanism', 'Retrovirus (RNA) uses reverse transcriptase to infect and destroy helper T-lymphocytes (CD4+)', 'Confirmed by ELISA/Western Blot', 'medium'],
                ['Contact Inhibition & Cancer', 'Normal cells stop dividing upon touching neighbours; cancer cells lose this control and metastasise', 'Triggered by oncogenes/carcinogens', 'hard'],
                ['IVF-ET & ZIFT', 'Fertilisation outside the body (test-tube baby) followed by transfer of zygote/early embryo to fallopian tube or uterus', 'Assisted Reproductive Technology (ART)', 'easy'],
                ['ICSI (Intracytoplasmic Sperm Injection)', 'Single sperm is injected directly into the ovum in the laboratory', 'Used for severe male-factor infertility', 'medium'],
                ['Copper-T (IUD)', 'Releases Cu ions inside uterus that suppress sperm motility and fertilising capacity', 'Reversible non-hormonal contraceptive', 'easy'],
                ['Vasectomy & Tubectomy', 'Permanent surgical sterilisation blocking vasa deferentia (males) or fallopian tubes (females)', 'Blocks gamete transport', 'easy'],
                ['Innate vs Acquired Immunity', 'Innate is non-specific from birth (skin, HCl, phagocytes); acquired is pathogen-specific with memory (B & T cells)', 'Memory enables faster secondary response', 'easy'],
                ['Active vs Passive Immunity', 'Active produces host antibodies (infection/vaccine); passive transfers ready-made antibodies (antivenom/colostrum)', 'Passive gives immediate short-term protection', 'medium'],
            ])
        );

        $geneticsEvolBiotech = G::mix(
            G::conceptBank('Genetics, Evolution & Biotechnology', [
                ['Mendel’s Law of Segregation', 'Allele pairs separate cleanly during gamete formation so each gamete carries one allele', 'Explains 3:1 F₂ monohybrid ratio', 'easy'],
                ['Independent Assortment', 'Different gene pairs assort independently during meiosis (9:3:3:1 dihybrid ratio)', 'Fails when genes are tightly linked', 'easy'],
                ['Turner’s & Klinefelter’s Syndromes', 'Turner is 45,XO (sterile female); Klinefelter is 47,XXY (male with gynaecomastia)', 'Sex chromosomal aneuploidy', 'medium'],
                ['Semi-Conservative DNA Replication', 'Each daughter DNA keeps one parental strand and one newly synthesised strand (Meselson & Stahl)', 'Leading continuous, lagging Okazaki fragments', 'easy'],
                ['Lac Operon (Inducible)', 'Lactose (allolactose) binds repressor protein, allowing RNA polymerase to transcribe lacZ, lacY, lacA', 'Classic prokaryotic gene regulation', 'hard'],
                ['Genetic Code Properties', 'Triplet, universal, degenerate (multiple codons per amino acid), non-overlapping and commaless', 'AUG = start; UAA/UAG/UGA = stop', 'medium'],
                ['Hardy–Weinberg Equilibrium', 'p² + 2pq + q² = 1 (allele frequencies stay constant without mutation, selection, drift or migration)', 'p + q = 1', 'hard'],
                ['Homologous vs Analogous Organs', 'Homologous share common ancestry (divergent evolution); analogous share function only (convergent evolution)', 'Forelimbs of vertebrates vs wings of butterfly & bird', 'medium'],
                ['Restriction Endonucleases', 'Molecular scissors (e.g. EcoRI) cutting DNA at specific palindromic recognition sequences', 'Produce sticky or blunt ends', 'easy'],
                ['PCR (Polymerase Chain Reaction)', 'Denaturation (94°C) → Annealing → Extension using thermostable Taq polymerase', 'Amplifies DNA exponentially (2ⁿ)', 'medium'],
                ['Bt Cotton', 'Transgenic crop carrying Bacillus thuringiensis cry genes producing insecticidal crystal proteins', 'Kills bollworms', 'easy'],
                ['ADA Deficiency Gene Therapy', 'Introducing functional ADA cDNA into patient lymphocytes using retroviral vector', 'First clinical gene therapy (1990)', 'hard'],
                ['Gel Electrophoresis', 'Separates negatively charged DNA fragments by size through agarose matrix toward anode', 'Visualised by ethidium bromide + UV', 'medium'],
                ['Human Genome Size', 'Approximately 3 × 10⁹ base pairs with ~20,000–25,000 protein-coding genes', 'Less than 2% codes for proteins', 'hard'],
                ['Darwin’s Natural Selection', 'Differential survival and reproduction of individuals with heritable advantageous variations', 'Branching descent', 'easy'],
            ]),
            function () {
                $a = G::r(12, 38);

                return G::num("In double-stranded DNA, if Adenine is {$a}%, what percentage is Cytosine?", 50 - $a, [$a, 100 - $a, 2 * $a], '%', "Chargaff's rule: A+C = 50% ⇒ C = 50 − {$a} = ".(50 - $a).'%.', 'medium');
            },
            function () {
                $p = G::pick([0.2, 0.3, 0.4, 0.6, 0.7]);
                $q = round(1 - $p, 1);

                return G::num("In Hardy–Weinberg equilibrium, if dominant allele frequency p = {$p}, find heterozygous frequency 2pq:", round(2 * $p * $q, 2), [round($p * $p, 2), round($q * $q, 2), $q], '', "q = 1 − {$p} = {$q} ⇒ 2pq = 2({$p})({$q}) = ".G::f(2 * $p * $q).'.', 'hard');
            }
        );

        $diversityEcology = G::conceptBank('Diversity, Classification & Ecology', [
            ['Five Kingdom Classification (Whittaker)', 'Monera, Protista, Fungi, Plantae and Animalia based on cell structure, body organisation and nutrition', 'Monera contains all prokaryotes', 'easy'],
            ['Bryophytes (Amphibians of Plant Kingdom)', 'Live on soil but require external water for motile male gametes to fertilise egg', 'Dominant phase is haploid gametophyte', 'easy'],
            ['Pteridophytes', 'First terrestrial plants to possess true vascular tissues (xylem and phloem)', 'Dominant sporophyte (ferns)', 'medium'],
            ['Gymnosperms vs Angiosperms', 'Gymnosperms bear naked ovules/seeds (cones); angiosperms enclose seeds inside fruits from ovaries', 'Double fertilisation only in angiosperms', 'easy'],
            ['Arthropoda', 'Largest animal phylum featuring jointed appendages, chitinous exoskeleton and open circulation', 'Includes insects, spiders & crabs', 'easy'],
            ['Chordata Diagnostic Features', 'Notochord, dorsal hollow nerve cord, pharyngeal gill slits and post-anal tail at some stage', 'Present in embryos of all chordates', 'medium'],
            ['10% Energy Law (Lindeman)', 'Only ~10% of energy at one trophic level transfers to the next higher level', 'Limits food chains to 3–5 steps', 'easy'],
            ['Ecological Pyramid of Energy', 'Always upright in every ecosystem because energy is lost as heat at each step', 'Pyramid of biomass in sea can be inverted', 'medium'],
            ['Exponential vs Logistic Growth', 'Exponential: dN/dt = rN (J-shaped); Logistic: dN/dt = rN[(K−N)/K] (S-shaped sigmoid)', 'K = carrying capacity', 'hard'],
            ['Mutualism (+, +)', 'Both species benefit (e.g. Lichens: algae + fungi; Mycorrhiza: fungus + plant roots)', 'Obligate or facultative partnership', 'easy'],
            ['In-situ vs Ex-situ Conservation', 'In-situ protects species in natural habitat (National Parks, Biosphere Reserves); Ex-situ moves them outside (Zoos, Seed banks)', 'Cryopreservation is ex-situ', 'medium'],
            ['Biodiversity Hotspots', 'Regions with high species richness and high endemism under severe threat (e.g. Western Ghats, Himalayas)', 'Priority conservation zones', 'medium'],
            ['Eutrophication', 'Nutrient enrichment (nitrates/phosphates) in lakes triggers algal blooms that deplete dissolved oxygen', 'Leads to aquatic death', 'medium'],
            ['Stratospheric Ozone Depletion', 'CFCs release Cl• radicals that catalytically break O₃ into O₂', 'Thinning increases UV-B radiation', 'easy'],
            ['Primary vs Secondary Succession', 'Primary starts on bare rock/lifeless area (slow); secondary starts on disturbed soil with prior life (faster)', 'Climax community is final stable stage', 'medium'],
        ]);

        // Middle & High School Science (Classes 6–10)
        $middleBio = G::mix(
            $cellBio,
            $reproHealth,
            $diversityEcology
        );

        $middleChem = G::mix(
            G::conceptBank('Matter, Reactions, Acids & Carbon', [
                ['Physical vs Chemical Change', 'Physical alters state/shape reversibly without new substance; chemical forms new substance(s)', 'Rusting of iron is chemical; melting ice is physical', 'easy'],
                ['Law of Conservation of Mass', 'Total mass of reactants equals total mass of products in any chemical reaction', 'Requires balancing equations', 'easy'],
                ['Combination vs Decomposition', 'Combination merges substances (2H₂ + O₂ → 2H₂O); decomposition splits one compound (CaCO₃ → CaO + CO₂)', 'Thermal/photolytic/electrolytic decomposition', 'easy'],
                ['Displacement Reaction', 'More reactive metal displaces less reactive metal from its salt (Fe + CuSO₄ → FeSO₄ + Cu)', 'Governed by reactivity series', 'easy'],
                ['pH Scale (0–14)', 'pH < 7 is acidic, pH = 7 is neutral, pH > 7 is basic (alkaline)', 'Universal indicator turns red in strong acid, violet in strong base', 'easy'],
                ['Neutralisation Reaction', 'Acid + Base → Salt + Water (e.g. HCl + NaOH → NaCl + H₂O)', 'Exothermic reaction', 'easy'],
                ['Baking Soda (NaHCO₃)', 'Mild non-corrosive base used in antacids, baking powder and soda-acid fire extinguishers', 'Releases CO₂ on heating or with acid', 'medium'],
                ['Plaster of Paris (CaSO₄·½H₂O)', 'Obtained by heating gypsum (CaSO₄·2H₂O) at 373 K; sets into hard mass with water', 'Used for casts and moulds', 'medium'],
                ['Rusting Prevention (Galvanisation)', 'Coating iron/steel with a thin protective layer of zinc to prevent oxidation', 'Zinc also provides sacrificial protection', 'medium'],
                ['Catenation in Carbon', 'Unique ability of carbon atoms to bond covalently with other carbon atoms forming long chains/rings', 'Backed by small size and strong C–C bond', 'medium'],
                ['Homologous Series', 'Family of organic compounds with same functional group where successive members differ by –CH₂– (14 u)', 'Similar chemical properties, graded physical properties', 'medium'],
                ['Saturated vs Unsaturated Hydrocarbons', 'Alkanes (single C–C, clean flame) vs Alkenes/Alkynes (C=C or C≡C, yellow sooty flame)', 'Unsaturated decolourise bromine water', 'hard'],
                ['Esterification Reaction', 'Carboxylic acid + Alcohol (with conc. H₂SO₄) → Sweet-smelling Ester + Water', 'Used in perfumes and flavouring', 'hard'],
                ['Saponification', 'Alkaline hydrolysis of an ester (or fat/oil with NaOH) producing soap and glycerol/alcohol', 'Cleansing via micelle formation', 'hard'],
                ['Complete vs Incomplete Combustion', 'Sufficient O₂ gives blue non-luminous hot flame (CO₂); insufficient O₂ gives yellow smoky flame (soot/CO)', 'Outer zone of candle flame is hottest', 'easy'],
                ['Suspension vs Colloid', 'Colloids (milk, fog) appear homogeneous and scatter light (Tyndall effect) without settling', 'True solutions do not show Tyndall effect', 'medium'],
                ['Avogadro Number', '6.022 × 10²³ particles per mole of any substance', 'Links mass to particle count', 'easy'],
                ['Bohr vs Rutherford Model', 'Rutherford discovered nucleus; Bohr introduced quantised stationary orbits preventing spiral collapse', 'Explained discrete atomic spectra', 'hard'],
            ])
        );

        $middlePhysics = G::mix(
            G::conceptBank('School Physics (Motion, Force, Light, Sound, Electricity)', [
                ['Balanced vs Unbalanced Forces', 'Balanced forces keep net force zero (no change in speed); unbalanced forces produce acceleration', 'Newton’s First Law (Inertia)', 'easy'],
                ['Friction Force', 'Opposes relative motion between surfaces in contact; sliding < static friction, rolling < sliding', 'Reduced by lubricants and ball bearings', 'easy'],
                ['Pressure Formula', 'P = Force / Area (SI unit Pascal = N/m²); smaller area gives larger pressure for same force', 'Why sharp knives cut easily', 'easy'],
                ['Laws of Reflection', 'Angle of incidence equals angle of reflection (∠i = ∠r); incident ray, normal and reflected ray are coplanar', 'Applies to plane and spherical mirrors', 'easy'],
                ['Concave vs Convex Mirror', 'Concave converges rays (used by dentists & headlights); Convex always gives virtual erect diminished image (rear-view)', 'Focal length of convex mirror is positive', 'medium'],
                ['Refraction & Snell’s Law', 'Bending of light across media: n₁ sin i = n₂ sin r; bends toward normal entering denser medium', 'Cause of apparent depth', 'medium'],
                ['Myopia vs Hypermetropia', 'Myopia (nearsighted) corrected by concave lens; Hypermetropia (farsighted) corrected by convex lens', 'Diverging vs converging correction', 'medium'],
                ['Sound Propagation', 'Mechanical longitudinal wave needing a material medium (travels fastest in solids, cannot travel in vacuum)', 'Frequency determines pitch; amplitude determines loudness', 'easy'],
                ['Ultrasound & Echo', 'Frequencies > 20 kHz; minimum distance for distinct echo in air (~344 m/s) is ~17.2 m', 'Used in SONAR and medical imaging', 'medium'],
                ['Newton’s Second Law', 'Rate of change of momentum is proportional to applied force (F = ma)', 'SI unit Newton', 'easy'],
                ['Newton’s Third Law', 'Every action has an equal and opposite reaction acting on two different bodies', 'Explains rocket recoil and walking', 'easy'],
                ['Free Fall & g', 'Acceleration due to gravity g ≈ 9.8 m/s² near Earth’s surface, independent of falling object’s mass', 'Weight W = mg; mass stays constant everywhere', 'easy'],
                ['Work & Energy Conservation', 'Work W = F·d cos θ; total mechanical energy (KE + PE) remains conserved without friction', '1 kWh = 3.6 × 10⁶ J', 'medium'],
                ['Ohm’s Law & Resistance', 'V = IR at constant temperature; R = ρ(L/A) increases with length and decreases with cross-sectional area', 'Alloys like nichrome have high resistivity', 'medium'],
                ['Series vs Parallel Domestic Wiring', 'Parallel circuits give full voltage (220 V) to every appliance and independent switches', 'Total resistance drops in parallel', 'medium'],
                ['Electric Power & Heating (Joule’s Law)', 'P = VI = I²R = V²/R; heat produced H = I²Rt', 'Basis of electric iron, toaster & fuse', 'medium'],
                ['Solenoid Magnetic Field', 'Current-carrying solenoid acts like a bar magnet with uniform field inside along its axis', 'Soft iron core makes an electromagnet', 'hard'],
            ]),
            function () {
                $v = G::r(4, 20);
                $t = G::r(2, 12);

                return G::num("A vehicle moves at constant speed {$v} m/s for {$t} s. Distance travelled is:", $v * $t, [$v + $t, $v / $t, 2 * $v * $t], ' m', "Distance = speed × time = {$v} × {$t} = ".($v * $t).' m.', 'easy');
            },
            function () {
                $i = G::r(2, 8);
                $r = G::r(3, 15);

                return G::num("A {$i} A current flows through a {$r} Ω bulb. Find the voltage across it:", $i * $r, [$i + $r, round($r / $i, 2), $i * $r * 2], ' V', "V = IR = {$i} × {$r} = ".($i * $r).' V.', 'easy');
            }
        );

        // Biology mappings (38 pairs)
        $bioMap = [
            'Prokaryotic vs Eukaryotic Cell Architecture' => $cellBio,
            'Cell Cycle Phases: Interphase, Mitosis & Meiosis Stages' => $cellBio,
            'Botany: Plant Life & Cell Biology' => $cellBio,
            'Cell Cycle, Mitosis, Meiosis & Biomolecules' => $cellBio,
            'Photosynthesis: Light Reaction, Calvin Cycle (C3) & Hatch-Slack Pathway (C4)' => $plantPhys,
            'Photosynthesis (C3/C4) & Cellular Respiration' => $plantPhys,
            'Cellular Respiration: Glycolysis, Krebs Cycle & Electron Transport Chain' => $plantPhys,
            'Plant Growth Regulators & Mineral Nutrition' => $plantPhys,
            'Five Kingdom Classification (Monera, Protista, Fungi, Plantae, Animalia)' => $diversityEcology,
            'Algae, Bryophytes, Pteridophytes, Gymnosperms & Angiosperms' => $diversityEcology,
            'Plant Kingdom & Morphology of Angiosperms' => $diversityEcology,
            'Non-Chordates & Chordates Phylum Characteristics' => $diversityEcology,
            'Breathing Mechanism, Respiratory Volumes (TV, VC) & Gas Transport' => $humanPhys,
            'Cardiac Cycle, ECG Interpretation & Double Circulation' => $humanPhys,
            'Digestion, Absorption of Macronutrients & Digestive Enzymes' => $humanPhys,
            'Digestion, Respiration & Circulation in Humans' => $humanPhys,
            'Nephron Structure, Urine Formation & Counter-Current Mechanism' => $humanPhys,
            'Sliding Filament Theory of Muscle Contraction & Neural Synapse Transmission' => $humanPhys,
            'Excretory System, Neural Transmission & Endocrine Control' => $humanPhys,
            'Microsporogenesis, Megasporogenesis & Double Fertilisation in Angiosperms' => $reproHealth,
            'Male & Female Reproductive Systems, Gametogenesis & Menstrual Cycle' => $reproHealth,
            'Human Reproductive System & Gametogenesis' => $reproHealth,
            'Fertilisation, Blastocyst Implantation & Placenta' => $reproHealth,
            'Contraceptive Methods & Assisted Reproductive Technologies (IVF, ICSI)' => $reproHealth,
            'Reproductive Health, STDs & Contraceptive Science' => $reproHealth,
            'Immune System: Innate vs Acquired Immunity, Antibodies, AIDS & Cancer' => $reproHealth,
            'Principles of Inheritance, Chromosomal Theory & Sex Determination' => $geneticsEvolBiotech,
            'Mendelian Genetics & Chromosomal Aberrations' => $geneticsEvolBiotech,
            'Molecular Basis of Inheritance: DNA Replication, Transcription & Genetic Code' => $geneticsEvolBiotech,
            'Molecular Biology: DNA Replication & Genetic Code' => $geneticsEvolBiotech,
            'Theories of Evolution, Hardy-Weinberg Principle & Human Evolution' => $geneticsEvolBiotech,
            'Biotechnology Principles (rDNA, Restriction Enzymes)' => $geneticsEvolBiotech,
            'Recombinant DNA Technology: Restriction Enzymes, Plasmids & PCR' => $geneticsEvolBiotech,
            'Biotechnology Applications in Agriculture (Bt Cotton) & Gene Therapy' => $geneticsEvolBiotech,
            'Biotechnology Applications in Medicine & Agriculture' => $geneticsEvolBiotech,
            'Organisms & Environment: Abiotic Factors, Adaptations & Population Growth Models' => $diversityEcology,
            'Ecosystem Dynamics: Productivity, Decomposition & Ecological Pyramids' => $diversityEcology,
            'Ecology, Ecosystem Pyramids & Biodiversity Conservation' => $diversityEcology,
            'Biodiversity Hotspots, Threats & In-situ vs Ex-situ Conservation' => $diversityEcology,
        ];
        foreach ($bioMap as $subtopic => $gen) {
            $g["Biology|{$subtopic}"] = $gen;
        }

        // Science mappings (38 pairs)
        $sciMap = [
            'Cell Structure, Organelles & Tissues' => $middleBio,
            'Animal Tissues (Epithelial, Muscular, Nervous)' => $middleBio,
            'Cell Organelles: Mitochondria, ER, Golgi & Nucleus' => $middleBio,
            'Plant Tissues (Meristematic & Permanent)' => $middleBio,
            'Improvement in Crop Yields & Organic Farming' => $middleBio,
            'Nutrition & Respiration in Organisms' => $middleBio,
            'Nutrition, Respiration & Circulation in Humans' => $humanPhys,
            'Transportation & Excretion in Humans' => $humanPhys,
            'Excretory System & Nephron Functioning' => $humanPhys,
            'Nervous System, Hormones & Reflex Arc' => $humanPhys,
            'Reproduction in Plants & Animals' => $reproHealth,
            'Mendels Laws of Monohybrid & Dihybrid Crosses' => $geneticsEvolBiotech,
            'Food Chains, Trophic Levels & Ozone Depletion' => $diversityEcology,
            'Acids, Bases & Universal Indicators' => $middleChem,
            'pH Scale, Neutralisation & Common Salts' => $middleChem,
            'Combustion, Fuels & Flame Zones' => $middleChem,
            'Metals, Non-Metals & Corrosion' => $middleChem,
            'Metals, Non-Metals & Reactivity Series' => $middleChem,
            'Physical & Chemical Changes' => $middleChem,
            'Balancing Chemical Equations & Types of Reactions' => $middleChem,
            'Carbon Compounds: Covalent Bonds, Homologous Series & Functional Groups' => $middleChem,
            'Elements, Compounds, Mixtures & Colloids' => $middleChem,
            'Laws of Chemical Combination & Mole Concept' => $middleChem,
            'States of Matter, Evaporation & Latent Heat' => $middleChem,
            'Thomson, Rutherford & Bohr Atomic Models' => $middleChem,
            'Force, Pressure & Friction' => $middlePhysics,
            'Light: Reflection, Mirrors & Lenses' => $middlePhysics,
            'Mirror Formula, Magnification & Spherical Mirrors' => $middlePhysics,
            'Snells Law, Refractive Index & Lens Formula' => $middlePhysics,
            'Motion, Speed & Distance-Time Graphs' => $middlePhysics,
            'Equations of Motion under Constant Acceleration' => $middlePhysics,
            'Newtons Laws of Motion & Momentum Conservation' => $middlePhysics,
            'Universal Law of Gravitation & Free Fall' => $middlePhysics,
            'Work-Energy Theorem, Kinetic & Potential Energy' => $middlePhysics,
            'Sound & Vibration Mechanics' => $middlePhysics,
            'Sound Waves, Frequency, Amplitude & Ultrasound Echoes' => $middlePhysics,
            'Ohms Law, Resistance, Resistivity & Series/Parallel Circuits' => $middlePhysics,
            'Electric Power, Heating Effect & Magnetic Field of a Solenoid' => $middlePhysics,
        ];
        foreach ($sciMap as $subtopic => $gen) {
            $g["Science|{$subtopic}"] = $gen;
        }

        return $g;
    }
}
