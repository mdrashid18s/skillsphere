<?php

namespace Database\Seeders;

use App\Models\Board;
use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Database\Seeder;

/** Reference catalog: categories, classes 6-12, boards, exams, and each class/exam own subjects, topics and subtopics. Idempotent. */
class CatalogSeeder extends Seeder
{
    private const SUBJECTS = [
        'physics' => ['Physics', 'atom', [
            'Kinematics' => ['Motion in a Straight Line', 'Projectile Motion'],
            'Laws of Motion' => ["Newton's Laws", 'Friction'],
            'Work, Energy & Power' => ['Work–Energy Theorem', 'Power'],
            'Current Electricity' => ["Ohm's Law", 'Resistor Networks'],
        ]],
        'chemistry' => ['Chemistry', 'flask', [
            'Atomic Structure' => ['Bohr Model', 'Quantum Numbers'],
            'Mole Concept' => ['Molar Mass', 'Stoichiometry'],
            'Chemical Bonding' => ['Ionic & Covalent Bonds', 'VSEPR Theory'],
            'Acids, Bases & Salts' => ['pH Scale', 'Neutralisation'],
        ]],
        'mathematics' => ['Mathematics', 'sigma', [
            'Algebra' => ['Linear Equations', 'Quadratic Equations'],
            'Calculus' => ['Differentiation', 'Integration'],
            'Trigonometry' => ['Trigonometric Ratios', 'Identities'],
            'Statistics & Probability' => ['Mean, Median & Mode', 'Probability'],
        ]],
        'biology' => ['Biology', 'dna', [
            'Cell Biology' => ['Cell Organelles', 'Cell Division'],
            'Genetics' => ['Mendelian Inheritance', 'Molecular Basis of Inheritance'],
            'Human Physiology' => ['Digestion & Absorption', 'Body Fluids & Circulation'],
            'Plant Physiology' => ['Photosynthesis', 'Transport in Plants'],
        ]],
        'science' => ['Science', 'microscope', [
            'Motion & Force' => ['Motion', 'Force and Laws of Motion'],
            'Electricity' => ['Electric Current', 'Resistance'],
            'Atoms & Molecules' => ['Atomic Mass', 'Acids & pH'],
            'Life Processes' => ['Nutrition', 'Photosynthesis'],
            'Heredity' => ['Inheritance', 'Cell Division'],
        ]],
    ];

    private const EXAMS = [
        ['neet', 'NEET UG', 'NEET', 'NTA', 'Medical entrance – Physics, Chemistry, Biology', ['physics', 'chemistry', 'biology']],
        ['jee-main', 'JEE Main', 'JEE Main', 'NTA', 'Engineering entrance – Physics, Chemistry, Mathematics', ['physics', 'chemistry', 'mathematics']],
        ['jee-adv', 'JEE Advanced', 'JEE Advanced', 'IITs', 'Advanced engineering entrance', ['physics', 'chemistry', 'mathematics']],
        ['cuet', 'CUET UG', 'CUET', 'NTA', 'Central universities – domain subjects', ['physics', 'chemistry', 'mathematics', 'biology']],
        ['bitsat', 'BITSAT', 'BITSAT', 'BITS Pilani', 'BITS admission test', ['physics', 'chemistry', 'mathematics']],
    ];

    public function run(): void
    {
        $classCat = Category::query()->updateOrCreate(['slug' => Category::CLASS_WISE], ['name' => 'Class-wise']);
        $examCat = Category::query()->updateOrCreate(['slug' => Category::ENTRANCE], ['name' => 'Entrance Exam']);

        foreach (range(6, 12) as $level) {
            $class = SchoolClass::query()->updateOrCreate(['level' => $level], ['category_id' => $classCat->id, 'name' => "Class {$level}", 'slug' => "class-{$level}"]);
            $this->ownSubjects('class_id', $class->id, $level <= 10 ? ['mathematics', 'science'] : ['physics', 'chemistry', 'mathematics', 'biology']);
        }

        foreach ([['cbse', 'CBSE', 'Central Board of Secondary Education'], ['icse', 'ICSE / ISC', 'Council for the Indian School Certificate Examinations'], ['state', 'State Board', 'State curriculum (NCERT-aligned)']] as [$slug, $name, $desc]) {
            Board::query()->updateOrCreate(['slug' => $slug], ['name' => $name, 'description' => $desc]);
        }

        foreach (self::EXAMS as [$slug, $name, $short, $by, $desc, $subs]) {
            $exam = EntranceExam::query()->updateOrCreate(['slug' => $slug], ['category_id' => $examCat->id, 'name' => $name, 'short_name' => $short, 'conducted_by' => $by, 'description' => $desc]);
            $this->ownSubjects('entrance_exam_id', $exam->id, $subs);
        }
    }

    /**
     * Give a class (class_id) or exam (entrance_exam_id) its own copies of the listed subjects,
     * each with its own topics and subtopics. Idempotent.
     *
     * @param  list<string>  $slugs
     */
    private function ownSubjects(string $ownerColumn, int $ownerId, array $slugs): void
    {
        foreach (array_values($slugs) as $order => $slug) {
            [$name, $icon, $topics] = self::SUBJECTS[$slug];
            $subject = Subject::query()->updateOrCreate(
                [$ownerColumn => $ownerId, 'slug' => $slug],
                ['name' => $name, 'icon' => $icon, 'display_order' => $order + 1],
            );
            $ti = 0;
            foreach ($topics as $topicName => $subs) {
                $topic = $subject->topics()->updateOrCreate(['slug' => str($topicName)->slug()->toString()], ['name' => $topicName, 'sort_order' => $ti++]);
                foreach ($subs as $si => $subName) {
                    $topic->subtopics()->updateOrCreate(['slug' => str($subName)->slug()->toString()], ['name' => $subName, 'sort_order' => $si]);
                }
            }
        }
    }
}
