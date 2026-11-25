/**
 * SAMPLE catalog used only by the demo adapter (NEXT_PUBLIC_DEMO_MODE=true).
 * In production this comes from GET /catalog/* backed by the
 * classes / boards / entrance_exams / subjects / topics / subtopics tables.
 */
import type { Board, EntranceExam, SchoolClass, Subject } from "@/types/catalog";

export const CLASSES: SchoolClass[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((level) => ({
  id: `class-${level}`,
  level,
  name: `Class ${level}`,
  description: level <= 5 ? "Primary" : level <= 8 ? "Middle school" : level <= 10 ? "Secondary" : "Senior secondary",
}));

export const BOARDS: Board[] = [
  { id: "cbse", name: "CBSE", description: "Central Board of Secondary Education" },
  { id: "icse", name: "ICSE / ISC", description: "Council for the Indian School Certificate Examinations" },
  { id: "state", name: "State Board", description: "State curriculum (NCERT-aligned)" },
];

export const EXAMS: EntranceExam[] = [
  { id: "neet", shortName: "NEET", name: "NEET UG", conductedBy: "NTA", description: "Medical entrance – Physics, Chemistry, Biology" },
  { id: "jee-main", shortName: "JEE Main", name: "JEE Main", conductedBy: "NTA", description: "Engineering entrance – Physics, Chemistry, Mathematics" },
  { id: "jee-adv", shortName: "JEE Advanced", name: "JEE Advanced", conductedBy: "IITs", description: "Advanced engineering entrance" },
  { id: "cuet", shortName: "CUET", name: "CUET UG", conductedBy: "NTA", description: "Central universities – domain subjects" },
  { id: "bitsat", shortName: "BITSAT", name: "BITSAT", conductedBy: "BITS Pilani", description: "BITS admission test" },
];

interface SubtopicDef { id: string; name: string }
interface TopicDef { id: string; name: string; subtopics: SubtopicDef[] }
interface SubjectDef extends Omit<Subject, "topicCount"> { topics: TopicDef[] }

const T = (id: string, name: string, subs: [string, string][]): TopicDef => ({
  id,
  name,
  subtopics: subs.map(([sid, sname]) => ({ id: sid, name: sname })),
});

const PHYSICS_TOPICS: TopicDef[] = [
  T("kinematics", "Kinematics", [["straight-line-motion", "Motion in a Straight Line"], ["projectile-motion", "Projectile Motion"]]),
  T("laws-of-motion", "Laws of Motion", [["newtons-laws", "Newton's Laws"], ["friction", "Friction"]]),
  T("work-energy", "Work, Energy & Power", [["work-energy-theorem", "Work–Energy Theorem"], ["power", "Power"]]),
  T("current-electricity", "Current Electricity", [["ohms-law", "Ohm's Law"], ["resistor-networks", "Resistor Networks"]]),
];
const CHEMISTRY_TOPICS: TopicDef[] = [
  T("atomic-structure", "Atomic Structure", [["bohr-model", "Bohr Model"], ["quantum-numbers", "Quantum Numbers"]]),
  T("mole-concept", "Mole Concept", [["molar-mass", "Molar Mass"], ["stoichiometry", "Stoichiometry"]]),
  T("chemical-bonding", "Chemical Bonding", [["bond-types", "Ionic & Covalent Bonds"], ["vsepr", "VSEPR Theory"]]),
  T("acids-bases", "Acids, Bases & Salts", [["ph-scale", "pH Scale"], ["neutralisation", "Neutralisation"]]),
];
const MATH_TOPICS: TopicDef[] = [
  T("algebra", "Algebra", [["linear-equations", "Linear Equations"], ["quadratic-equations", "Quadratic Equations"]]),
  T("calculus", "Calculus", [["differentiation", "Differentiation"], ["integration", "Integration"]]),
  T("trigonometry", "Trigonometry", [["trig-ratios", "Trigonometric Ratios"], ["trig-identities", "Identities"]]),
  T("statistics-probability", "Statistics & Probability", [["central-tendency", "Mean, Median & Mode"], ["probability", "Probability"]]),
];
const BIOLOGY_TOPICS: TopicDef[] = [
  T("cell-biology", "Cell Biology", [["cell-organelles", "Cell Organelles"], ["cell-division", "Cell Division"]]),
  T("genetics", "Genetics", [["mendelian-inheritance", "Mendelian Inheritance"], ["molecular-basis", "Molecular Basis of Inheritance"]]),
  T("human-physiology", "Human Physiology", [["digestion", "Digestion & Absorption"], ["circulation", "Body Fluids & Circulation"]]),
  T("plant-physiology", "Plant Physiology", [["photosynthesis", "Photosynthesis"], ["plant-transport", "Transport in Plants"]]),
];
/** Class 6–10 "Science" reuses subtopic pools from the three sciences. */
const SCIENCE_TOPICS: TopicDef[] = [
  T("sci-motion", "Motion & Force", [["straight-line-motion", "Motion in a Straight Line"], ["newtons-laws", "Newton's Laws"]]),
  T("sci-electricity", "Electricity", [["ohms-law", "Ohm's Law"], ["resistor-networks", "Resistor Networks"]]),
  T("sci-matter", "Atoms & Molecules", [["molar-mass", "Molar Mass"], ["ph-scale", "Acids & pH"]]),
  T("sci-life", "Life Processes", [["digestion", "Nutrition & Digestion"], ["photosynthesis", "Photosynthesis"]]),
  T("sci-heredity", "Heredity", [["mendelian-inheritance", "Mendelian Inheritance"], ["cell-division", "Cell Division"]]),
];

export const SUBJECTS: SubjectDef[] = [
  { id: "physics", name: "Physics", icon: "atom", topics: PHYSICS_TOPICS },
  { id: "chemistry", name: "Chemistry", icon: "flask", topics: CHEMISTRY_TOPICS },
  { id: "mathematics", name: "Mathematics", icon: "sigma", topics: MATH_TOPICS },
  { id: "biology", name: "Biology", icon: "dna", topics: BIOLOGY_TOPICS },
  { id: "science", name: "Science", icon: "microscope", topics: SCIENCE_TOPICS },
];

export function subjectIdsForClass(level: number): string[] {
  return level <= 10 ? ["mathematics", "science"] : ["physics", "chemistry", "mathematics", "biology"];
}

export function subjectIdsForExam(examId: string): string[] {
  switch (examId) {
    case "neet":
      return ["physics", "chemistry", "biology"];
    case "jee-main":
    case "jee-adv":
    case "bitsat":
      return ["physics", "chemistry", "mathematics"];
    default:
      return ["physics", "chemistry", "mathematics", "biology"];
  }
}

export function findSubject(id?: string) {
  return SUBJECTS.find((s) => s.id === id);
}

export function findTopic(subjectId?: string, topicId?: string) {
  return findSubject(subjectId)?.topics.find((t) => t.id === topicId);
}

/** Map a subtopic id to its canonical (non-Science) subject/topic for question pools. */
export function canonicalOf(subtopicId: string): { subjectId: string; topicId: string } | undefined {
  for (const s of SUBJECTS) {
    if (s.id === "science") continue;
    for (const t of s.topics) if (t.subtopics.some((st) => st.id === subtopicId)) return { subjectId: s.id, topicId: t.id };
  }
  return undefined;
}

export function subtopicName(subtopicId: string): string {
  for (const s of SUBJECTS) for (const t of s.topics) for (const st of t.subtopics) if (st.id === subtopicId) return st.name;
  return subtopicId;
}

export function topicNameOfSubtopic(subtopicId: string): string {
  const c = canonicalOf(subtopicId);
  return findTopic(c?.subjectId, c?.topicId)?.name ?? "General";
}
