<?php

namespace App\Services\Testing\Import;

use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use RuntimeException;
use ZipArchive;

/**
 * The downloadable templates (Question_Bank_Import_Template.csv / .docx), filled with sample questions
 * that use course, subject and topic names from this site's catalog, so a template imports as it is.
 * docx() / csv() also take any list of questions (used by the tests to build large files).
 */
class ImportTemplates
{
    public const CSV_COLUMNS = [
        'question_type', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f', 'correct_answer', 'course', 'subject', 'topic', 'chapter',
        'difficulty', 'marks', 'negative_marks', 'explanation', 'source', 'year', 'question_hi', 'option_a_hi', 'option_b_hi', 'option_c_hi', 'option_d_hi', 'option_e_hi', 'option_f_hi', 'explanation_hi',
    ];

    /**
     * Sample questions. course: class level or exam slug; topic: a word of the topic's name.
     *
     * @var list<array<string, mixed>>
     */
    private const SAMPLES = [
        [
            'course' => 12, 'subject' => 'physics', 'topic' => 'kinematics',
            'question' => 'A ball is thrown with speed $u = 20\ \text{m/s}$ at an angle of $45^\circ$ with the horizontal. Taking $g = 10\ \text{m/s}^2$, what is its horizontal range?',
            'options' => ['A' => '20 m', 'B' => '40 m', 'C' => '60 m', 'D' => '80 m'], 'answer' => 'B', 'difficulty' => 'medium', 'marks' => 4, 'negative' => 1,
            'explanation' => 'Range $R = \frac{u^2 \sin 2\theta}{g} = \frac{400 \times 1}{10} = 40$ m.', 'image' => true, 'equation' => true,
        ],
        [
            'course' => 12, 'subject' => 'chemistry', 'topic' => 'mole',
            'question' => 'How many moles of water ($H_2O$) are there in 36 g of water? (Molar mass of $H_2O$ = 18 g/mol)',
            'options' => ['A' => '1', 'B' => '2', 'C' => '3', 'D' => '0.5'], 'answer' => 'B', 'difficulty' => 'easy', 'marks' => 4, 'negative' => 1,
            'explanation' => 'Moles = mass ÷ molar mass = 36 ÷ 18 = 2.',
        ],
        [
            'course' => 10, 'subject' => 'mathematics', 'topic' => 'quadratic',
            'question' => 'The roots of the quadratic equation $x^2 - 5x + 6 = 0$ are:',
            'options' => ['A' => '2 and 3', 'B' => '−2 and −3', 'C' => '1 and 6', 'D' => '−1 and 6'], 'answer' => 'A', 'difficulty' => 'medium', 'marks' => 4, 'negative' => 1,
            'explanation' => '$x^2 - 5x + 6 = (x - 2)(x - 3)$, so $x = 2$ or $x = 3$.',
        ],
        [
            'course' => 12, 'subject' => 'biology', 'topic' => 'cell',
            'question' => 'Which cell organelle is known as the powerhouse of the cell?',
            'options' => ['A' => 'Nucleus', 'B' => 'Ribosome', 'C' => 'Mitochondria', 'D' => 'Golgi body'], 'answer' => 'C', 'difficulty' => 'easy', 'marks' => 4, 'negative' => 1,
            'explanation' => 'Mitochondria make most of the cell\'s energy (ATP) by cellular respiration.',
            'hi' => ['question' => 'कोशिका का "ऊर्जा घर" किस कोशिकांग को कहा जाता है?', 'A' => 'केंद्रक', 'B' => 'राइबोसोम', 'C' => 'माइटोकॉन्ड्रिया', 'D' => 'गॉल्जी काय', 'explanation' => 'माइटोकॉन्ड्रिया कोशिकीय श्वसन से अधिकतर ऊर्जा (ATP) बनाते हैं।'],
        ],
        [
            // Multiple correct: two or more options are right; the answer lists every correct letter.
            'course' => 12, 'subject' => 'chemistry', 'topic' => 'bonding',
            'question' => 'Which of the following molecules are non-polar? (More than one option is correct.)',
            'options' => ['A' => '$CO_2$', 'B' => '$H_2O$', 'C' => '$CH_4$', 'D' => '$NH_3$'], 'answer' => 'AC', 'difficulty' => 'medium', 'marks' => 4, 'negative' => 1,
            'explanation' => '$CO_2$ (linear) and $CH_4$ (tetrahedral) are symmetrical, so their bond dipoles cancel. $H_2O$ and $NH_3$ are polar.',
        ],
        [
            'course' => 'jee-main', 'subject' => 'mathematics', 'topic' => 'calculus',
            'question' => 'If $f(x) = \sin x$, then $f\'\left(\frac{\pi}{2}\right)$ is equal to:',
            'options' => ['A' => '0', 'B' => '1', 'C' => '−1', 'D' => '$\frac{\pi}{2}$'], 'answer' => 'A', 'difficulty' => 'hard', 'marks' => 4, 'negative' => 1,
            'explanation' => '$f\'(x) = \cos x$ and $\cos \frac{\pi}{2} = 0$.',
        ],
    ];

    /**
     * A sample answer of two or more plain letters ("AC") belongs to a multiple-correct question.
     */
    private static function isMultipleAnswer(mixed $answer): bool
    {
        return preg_match('/^[A-F]{2,6}$/', (string) $answer) === 1;
    }

    /**
     * The sample questions with this site's course, subject and topic names.
     *
     * @return list<array<string, mixed>>
     */
    public function samples(): array
    {
        $out = [];
        foreach (self::SAMPLES as $s) {
            $owner = is_int($s['course'])
                ? SchoolClass::query()->where('level', $s['course'])->first()
                : EntranceExam::query()->where('slug', $s['course'])->first();
            $subject = $owner ? Subject::query()->where($owner instanceof SchoolClass ? 'class_id' : 'entrance_exam_id', $owner->id)->where('slug', $s['subject'])->first() : null;
            $topic = $subject?->topics()->where('name', 'like', '%'.$s['topic'].'%')->orderBy('sort_order')->first() ?? $subject?->topics()->orderBy('sort_order')->first();
            if (! $topic) {
                continue;
            }
            $out[] = ['course' => $owner instanceof SchoolClass ? $owner->name : $owner->short_name, 'subject' => $subject->name, 'topic' => $topic->name] + $s;
        }
        if (! $out) {
            // A catalog without these subjects: one plain sample on the first topic there is.
            $subject = Subject::query()->whereHas('topics')->with('schoolClass', 'entranceExam')->orderBy('id')->first();
            if ($subject) {
                $out[] = ['course' => $subject->schoolClass?->name ?? $subject->entranceExam?->short_name, 'subject' => $subject->name, 'topic' => $subject->topics()->orderBy('sort_order')->value('name')] + self::SAMPLES[3];
            }
        }

        return $out;
    }

    /**
     * The catalog as people should write it: every course (classes by level, then exams) with its subjects
     * and their topics. $course ("class:3" / "exam:2") keeps one course only.
     *
     * @return list<array{course: string, subjects: list<array{name: string, topics: list<string>}>}>
     */
    public function catalog(?string $course = null): array
    {
        [$type, $id] = $course ? explode(':', $course, 2) + [1 => null] : [null, null];
        $subjects = Subject::query()
            ->with(['topics' => fn ($q) => $q->orderBy('sort_order')->orderBy('id')])
            ->when($type === 'class', fn ($q) => $q->where('class_id', (int) $id))
            ->when($type === 'exam', fn ($q) => $q->where('entrance_exam_id', (int) $id))
            ->orderBy('display_order')->orderBy('id')
            ->get();
        $out = [];
        $owners = collect()
            ->concat(SchoolClass::query()->when($type === 'exam', fn ($q) => $q->whereRaw('1 = 0'))->when($type === 'class', fn ($q) => $q->whereKey((int) $id))->orderBy('level')->get())
            ->concat(EntranceExam::query()->when($type === 'class', fn ($q) => $q->whereRaw('1 = 0'))->when($type === 'exam', fn ($q) => $q->whereKey((int) $id))->orderBy('id')->get());
        foreach ($owners as $owner) {
            $isClass = $owner instanceof SchoolClass;
            $mine = $subjects->filter(fn (Subject $s) => $isClass ? (int) $s->class_id === $owner->id : (int) $s->entrance_exam_id === $owner->id);
            if ($mine->isEmpty()) {
                continue;
            }
            $out[] = [
                'course' => $isClass ? $owner->name : (string) $owner->short_name,
                'subjects' => $mine->map(fn (Subject $s) => ['name' => $s->name, 'topics' => $s->topics->pluck('name')->all()])->values()->all(),
            ];
        }

        return $out;
    }

    /** "Class 12" / "NEET" for a course key, or null for all courses. */
    public function courseName(?string $course): ?string
    {
        if (! $course) {
            return null;
        }
        [$type, $id] = explode(':', $course, 2) + [1 => null];

        return $type === 'class' ? SchoolClass::query()->whereKey((int) $id)->value('name') : EntranceExam::query()->whereKey((int) $id)->value('short_name');
    }

    /** What each CSV column takes (the guide row under the column names). */
    private const CSV_GUIDE = [
        'question_type' => '# GUIDE → REQUIRED: single_correct_mcq or multiple_correct_mcq',
        'question' => 'REQUIRED: the question. Formulas between $ signs, e.g. $x^2$',
        'option_a' => 'REQUIRED: option A', 'option_b' => 'REQUIRED: option B', 'option_c' => 'optional: option C (a question has 2 to 6 options)', 'option_d' => 'optional: option D', 'option_e' => 'optional: option E', 'option_f' => 'optional: option F (fill options in order, no gaps)',
        'correct_answer' => 'REQUIRED: the correct letter, e.g. B (multiple correct: every correct letter, e.g. A, C)',
        'course' => 'REQUIRED: class or exam, e.g. Class 12 or NEET',
        'subject' => 'REQUIRED: as in the catalog rows at the bottom',
        'topic' => 'REQUIRED: topic (chapter) of that subject',
        'chapter' => 'optional: used only when topic is empty',
        'difficulty' => 'REQUIRED: easy, medium or hard',
        'marks' => 'REQUIRED: whole number 1–20',
        'negative_marks' => 'optional: checked only (set per course in Test settings)',
        'explanation' => 'optional: the solution',
        'source' => 'optional: practice, ncert, mock or pyq',
        'year' => 'optional: exam year for pyq',
        'question_hi' => 'optional: question in Hindi', 'option_a_hi' => 'optional: option A in Hindi', 'option_b_hi' => 'optional: option B in Hindi',
        'option_c_hi' => 'optional: option C in Hindi', 'option_d_hi' => 'optional: option D in Hindi', 'option_e_hi' => 'optional: option E in Hindi', 'option_f_hi' => 'optional: option F in Hindi', 'explanation_hi' => 'optional: explanation in Hindi',
    ];

    /**
     * The CSV template (UTF-8 with BOM, so Excel shows Hindi and symbols correctly): the column names, a
     * guide row saying what each column takes, how-to notes, the sample questions and, at the bottom, every
     * course / subject / topic name to copy. Rows whose first cell starts with "#" are skipped on import.
     *
     * @param  list<array<string, mixed>>|null  $questions
     */
    public function csv(?array $questions = null, bool $withNotes = true, ?string $course = null): string
    {
        $fh = fopen('php://temp', 'r+');
        fwrite($fh, "\xEF\xBB\xBF");
        $put = fn (array $row) => fputcsv($fh, $row, ',', '"', '');
        $width = count(self::CSV_COLUMNS);
        $at = array_flip(self::CSV_COLUMNS);
        $note = function (array $cells) use ($put, $width, $at) {
            $row = array_fill(0, $width, '');
            foreach ($cells as $column => $value) {
                $row[$at[$column]] = $value;
            }
            $put($row);
        };

        $put(self::CSV_COLUMNS);
        if ($withNotes) {
            $put(array_values(self::CSV_GUIDE));
            foreach ([
                '# HOW TO USE: one question per row, under these rows. Keep the first row (column names) exactly as it is. Rows starting with # are notes and are skipped.',
                '# Save as "CSV UTF-8 (Comma delimited)" so Hindi and symbols stay correct. Upload on Admin → Question bank → Bulk Import.',
                '# ALL OR NOTHING: every row is checked first. If any row has a mistake nothing is imported, and you get a list of every mistake with how to fix it.',
                '# Imported questions go to the reviewer and are live for students only after the reviewer publishes them.',
                '# SAMPLES: the rows below are examples using real catalog names. Replace them with your questions (or keep them as a guide and delete before uploading).',
            ] as $line) {
                $note(['question_type' => $line]);
            }
        }
        foreach ($questions ?? $this->samples() as $q) {
            $put([
                self::isMultipleAnswer($q['answer']) ? 'multiple_correct_mcq' : 'single_correct_mcq', $q['question'], $q['options']['A'] ?? '', $q['options']['B'] ?? '', $q['options']['C'] ?? '', $q['options']['D'] ?? '', $q['options']['E'] ?? '', $q['options']['F'] ?? '', self::isMultipleAnswer($q['answer']) ? implode(', ', str_split((string) $q['answer'])) : $q['answer'],
                $q['course'], $q['subject'], $q['topic'], $q['chapter'] ?? '', $q['difficulty'], $q['marks'], $q['negative'] ?? '', $q['explanation'] ?? '',
                $q['source'] ?? '', $q['year'] ?? '', $q['hi']['question'] ?? '', $q['hi']['A'] ?? '', $q['hi']['B'] ?? '', $q['hi']['C'] ?? '', $q['hi']['D'] ?? '', $q['hi']['E'] ?? '', $q['hi']['F'] ?? '', $q['hi']['explanation'] ?? '',
            ]);
        }
        if ($withNotes) {
            $catalog = $this->catalog($course);
            $note(['question_type' => '# CATALOG: copy course, subject and topic names from here (capitals and spaces don’t matter, spelling does)', 'course' => 'course', 'subject' => 'subject', 'topic' => 'topics (use one)']);
            foreach ($catalog as $c) {
                foreach ($c['subjects'] as $s) {
                    $note(['question_type' => '#', 'course' => $c['course'], 'subject' => $s['name'], 'topic' => implode(' | ', $s['topics']) ?: '(no topics yet — add them in Catalog)']);
                }
            }
        }
        rewind($fh);
        $csv = (string) stream_get_contents($fh);
        fclose($fh);

        return $csv;
    }

    /* ------------------------------------------------------------------------------- Word template */

    private const NAVY = '1C2541';

    private const ROYAL = '3E55C8';

    private const MUTED = '5B6478';

    private const LINE = 'D9DEE8';

    private const TINT = 'EEF2FB';

    /**
     * The Word template: a cover, how it works, the field guide, a block to copy, tips, the full catalog
     * (course → subject → topics) and then the questions in the format the importer reads. Everything
     * before the first "Q1." is skipped by the importer.
     *
     * @param  list<array<string, mixed>>|null  $questions
     */
    public function docx(?array $questions = null, bool $withInstructions = true, ?string $course = null): string
    {
        $questions ??= $this->samples();
        $body = '';
        $media = [];

        if ($withInstructions) {
            $catalog = $this->catalog($course);
            $courseName = $this->courseName($course);
            $topicCount = array_sum(array_map(fn ($c) => array_sum(array_map(fn ($s) => count($s['topics']), $c['subjects'])), $catalog));
            $subjectCount = array_sum(array_map(fn ($c) => count($c['subjects']), $catalog));

            // Cover
            $body .= $this->p([['SKILLSPHERE  ·  QUESTION BANK', ['b', 'color' => self::ROYAL, 'size' => 18, 'spacing' => 40]]], ['after' => 60]);
            $body .= $this->p([['Bulk Import Template', ['b', 'color' => self::NAVY, 'size' => 52]]], ['style' => 'Title', 'after' => 60]);
            $body .= $this->p([[($courseName ?? 'All courses').'  ·  Word document  ·  '.now()->format('j M Y').'  ·  '.$subjectCount.' subjects, '.$topicCount.' topics', ['color' => self::MUTED, 'size' => 20]]], ['after' => 200, 'border' => self::ROYAL]);

            $body .= $this->callout('How it works', [
                [['1  ', ['b', 'color' => self::ROYAL]], ['Write your questions at the end of this document, in the format shown below (keep everything else as it is).', []]],
                [['2  ', ['b', 'color' => self::ROYAL]], ['Upload the file on Admin → Question bank → Bulk Import.', []]],
                [['3  ', ['b', 'color' => self::ROYAL]], ['Every question is checked first. If even one has a mistake, nothing is imported and you get a list of every mistake with how to fix it.', []]],
                [['4  ', ['b', 'color' => self::ROYAL]], ['Imported questions go to the reviewer; students get them only after the reviewer publishes them.', []]],
            ]);

            // 1. Field guide
            $body .= $this->heading('1.  Question format');
            $body .= $this->p([['Each question is a block of lines. The first word of a line tells the importer what it is.', ['color' => self::MUTED]]]);
            $body .= $this->table(
                ['Line starts with', 'Needed', 'What to write', 'Example'],
                [
                    ['Q1.  Q2. …', 'Required', 'Q and the question number, then the question. It can go on for more lines and have pictures, tables and equations.', 'Q1. What is the SI unit of force?'],
                    ['A)  B)  C) …', 'Required', '2 to 6 options (A to F, in order), each on its own line. An option can be text, a formula or a picture.', 'A) Newton'],
                    ['Type:', 'Required', '"Single correct MCQ" (one correct option) or "Multiple correct MCQ" (two or more correct options).', 'Type: Single correct MCQ'],
                    ['Answer:', 'Required', 'The letter of the correct option. Multiple correct: every correct letter, separated by commas.', 'Answer: A   ·   Answer: A, C'],
                    ['Course:', 'Required', 'The class or exam, as in the catalog (section 4).', 'Course: Class 12'],
                    ['Subject:', 'Required', 'A subject of that course.', 'Subject: Physics'],
                    ['Topic:', 'Required', 'A topic (chapter) of that subject. "Chapter:" also works.', 'Topic: Laws of Motion'],
                    ['Difficulty:', 'Required', 'Easy, Medium or Hard.', 'Difficulty: Medium'],
                    ['Marks:', 'Required', 'A whole number from 1 to 20.', 'Marks: 4'],
                    ['Negative marks:', 'Optional', 'Checked only — negative marking is set per course in Test settings.', 'Negative marks: 1'],
                    ['Source:', 'Optional', 'Practice, NCERT, Mock or PYQ.', 'Source: NCERT'],
                    ['Year:', 'Optional', 'The exam year, for PYQ questions.', 'Year: 2024'],
                    ['Explanation:', 'Optional', 'The solution. It can go on for more lines, until the next question.', 'Explanation: F = ma, so …'],
                ],
                [1900, 1000, 3900, 2826],
                fn (int $col, string $text) => match ($col) {
                    0 => [[$text, ['b', 'color' => self::NAVY, 'font' => 'Consolas', 'size' => 19]]],
                    1 => [[$text, $text === 'Required' ? ['b', 'color' => 'B42318', 'size' => 18] : ['color' => self::MUTED, 'size' => 18]]],
                    3 => [[$text, ['color' => self::MUTED, 'font' => 'Consolas', 'size' => 18]]],
                    default => [[$text, ['size' => 19]]],
                },
            );

            // 2. Block to copy
            $body .= $this->heading('2.  Copy this block for each question');
            $block = [
                'Q__. Write the question here',
                'A) First option', 'B) Second option', 'C) Third option', 'D) Fourth option',
                'Type: Single correct MCQ', 'Answer: ', 'Course: '.($courseName ?? ''), 'Subject: ', 'Topic: ', 'Difficulty: Medium', 'Marks: 4', 'Negative marks: 1',
                'Explanation: Write the solution here',
            ];
            $body .= $this->box(array_map(fn ($l) => [[$l, ['font' => 'Consolas', 'size' => 19, 'color' => self::NAVY]]], $block));

            // 3. Tips
            $body .= $this->heading('3.  Formulas, pictures and formatting');
            foreach ([
                ['Formulas: ', 'use Word’s equation tool (Insert → Equation), or write LaTeX between $ signs, e.g. $x^2$, $\frac{a}{b}$, $\sqrt{2}$.'],
                ['Pictures: ', 'Insert → Pictures → This Device (PNG or JPG, up to 4 MB). Put them where they belong: in the question, an option or the explanation.'],
                ['Tables: ', 'can be part of the question, an option or the explanation.'],
                ['Formatting: ', 'bold, italic, underline, superscript (x²) and subscript (H₂O) are kept.'],
                ['Numbering: ', 'Q numbers only need to be in order for you; questions are imported in the order they appear.'],
                ['Size: ', 'up to 2,000 questions and 20 MB per file. Split bigger sets into more files.'],
            ] as [$label, $text]) {
                $body .= $this->p([['•  ', ['b', 'color' => self::ROYAL]], [$label, ['b']], [$text, []]], ['after' => 60, 'indent' => 240]);
            }

            // 4. Catalog
            $body .= $this->heading('4.  Catalog — course, subject and topic names');
            $body .= $this->p([['Write the names as they are here. Capital letters and spaces don’t matter; spelling does.', ['color' => self::MUTED]]]);
            $rows = [];
            foreach ($catalog as $c) {
                $rows[] = ['__group' => $c['course']];
                foreach ($c['subjects'] as $s) {
                    $rows[] = [$s['name'], $s['topics'] ? implode('  ·  ', $s['topics']) : 'No topics yet — add them in Catalog first'];
                }
            }
            $body .= $this->table(['Subject', 'Topics (use one)'], $rows, [2600, 7026], fn (int $col, string $text) => [[$text, $col === 0 ? ['b', 'size' => 19] : ['size' => 18, 'color' => '333B4D']]]);

            // 5. Questions
            $body .= '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
            $body .= $this->heading('5.  Your questions');
            $body .= $this->p([['The questions below are samples using real catalog names. Replace them with your own, or delete them before uploading.', ['color' => self::MUTED]]], ['after' => 200]);
        }

        foreach (array_values($questions) as $i => $q) {
            $n = $i + 1;
            $body .= $this->p([["Q{$n}. ", ['b', 'color' => self::ROYAL]], ...$this->textRuns($q['question'])], ['before' => 120, 'after' => 80]);
            if (! empty($q['image'])) {
                $id = 'rIdImg'.(count($media) + 1);
                $media[$id] = $this->diagram();
                $body .= $this->p([], ['align' => 'center'], $this->drawing($id, count($media), 360, 200));
            }
            foreach (Question::OPTION_LABELS as $letter) {
                if (array_key_exists($letter, $q['options'])) {
                    $body .= $this->p([["{$letter}) ", ['b', 'color' => self::NAVY]], ...$this->textRuns((string) $q['options'][$letter])], ['after' => 20, 'indent' => 240]);
                }
            }
            $isMultiple = self::isMultipleAnswer($q['answer']);
            $lines = ['Type' => $isMultiple ? 'Multiple correct MCQ' : 'Single correct MCQ', 'Answer' => $isMultiple ? implode(', ', str_split((string) $q['answer'])) : $q['answer'], 'Course' => $q['course'], 'Subject' => $q['subject'], 'Topic' => $q['topic'], 'Difficulty' => ucfirst($q['difficulty']), 'Marks' => $q['marks']];
            if (isset($q['negative'])) {
                $lines['Negative marks'] = $q['negative'];
            }
            if (! empty($q['source'])) {
                $lines['Source'] = $q['source'];
            }
            if (! empty($q['year'])) {
                $lines['Year'] = $q['year'];
            }
            $first = true;
            foreach ($lines as $label => $value) {
                $body .= $this->p([["{$label}: ", ['b', 'color' => self::MUTED, 'size' => 19]], [(string) $value, ['size' => 19]]], ['after' => 0, 'before' => $first ? 100 : 0]);
                $first = false;
            }
            if (! empty($q['equation'])) {
                // The solution's formula made with Word's equation tool (Office Math), to show that it works.
                $body .= $this->p([['Explanation: ', ['b', 'color' => self::MUTED, 'size' => 19]], ['Range ', []]], ['before' => 80], $this->rangeEquation().$this->r(' = 400 × 1 ÷ 10 = 40 m.', []));
            } elseif (($q['explanation'] ?? '') !== '') {
                $body .= $this->p([['Explanation: ', ['b', 'color' => self::MUTED, 'size' => 19]], ...$this->textRuns($q['explanation'])], ['before' => 80]);
            }
            // A thin rule between questions (an empty line: the importer skips it).
            $body .= $this->p([], ['after' => 120, 'border' => self::LINE]);
        }

        return $this->package($body, $media, $withInstructions);
    }

    /**
     * Text with x^2 / H_2O written as LaTeX between $ signs stays as it is (the importer reads $…$);
     * "<sub>" / "<sup>" markers become real Word subscript / superscript.
     *
     * @return list<array{0: string, 1: array<int|string, mixed>}>
     */
    private function textRuns(string $text): array
    {
        $runs = [];
        foreach (preg_split('/(<su[bp]>.*?<\/su[bp]>)/u', $text, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) ?: [] as $part) {
            if (preg_match('/^<(su[bp])>(.*)<\/su[bp]>$/u', $part, $m)) {
                $runs[] = [$m[2], [$m[1]]];
            } else {
                $runs[] = [$part, []];
            }
        }

        return $runs;
    }

    private function heading(string $text): string
    {
        return $this->p([[$text, ['b', 'color' => self::NAVY, 'size' => 28]]], ['style' => 'Heading1', 'before' => 320, 'after' => 120]);
    }

    /**
     * A paragraph. $o: style, align, before / after (twips), indent (twips), border (bottom rule colour).
     *
     * @param  list<array{0: string, 1: array<int|string, mixed>}>  $runs
     * @param  array<string, mixed>  $o
     */
    private function p(array $runs, array $o = [], string $extra = ''): string
    {
        $ppr = '';
        if (isset($o['style'])) {
            $ppr .= '<w:pStyle w:val="'.$o['style'].'"/>';
        }
        if (isset($o['border'])) {
            $ppr .= '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="'.$o['border'].'"/></w:pBdr>';
        }
        if (isset($o['before']) || isset($o['after'])) {
            $ppr .= '<w:spacing'.(isset($o['before']) ? ' w:before="'.$o['before'].'"' : '').(isset($o['after']) ? ' w:after="'.$o['after'].'"' : '').'/>';
        }
        if (isset($o['indent'])) {
            $ppr .= '<w:ind w:left="'.$o['indent'].'"/>';
        }
        if (isset($o['align'])) {
            $ppr .= '<w:jc w:val="'.$o['align'].'"/>';
        }

        return '<w:p>'.($ppr ? "<w:pPr>{$ppr}</w:pPr>" : '').implode('', array_map(fn ($r) => $this->r($r[0], $r[1]), $runs)).$extra.'</w:p>';
    }

    /** @param array<int|string, mixed> $props b, i, sup, sub, color, size (half-points), font, spacing */
    private function r(string $text, array $props): string
    {
        $rpr = '';
        if (isset($props['font'])) {
            $rpr .= '<w:rFonts w:ascii="'.$props['font'].'" w:hAnsi="'.$props['font'].'"/>';
        }
        if (in_array('b', $props, true)) {
            $rpr .= '<w:b/>';
        }
        if (in_array('i', $props, true)) {
            $rpr .= '<w:i/>';
        }
        if (isset($props['color'])) {
            $rpr .= '<w:color w:val="'.$props['color'].'"/>';
        }
        if (isset($props['spacing'])) {
            $rpr .= '<w:spacing w:val="'.$props['spacing'].'"/>';
        }
        if (isset($props['size'])) {
            $rpr .= '<w:sz w:val="'.$props['size'].'"/><w:szCs w:val="'.$props['size'].'"/>';
        }
        if (in_array('sup', $props, true)) {
            $rpr .= '<w:vertAlign w:val="superscript"/>';
        }
        if (in_array('sub', $props, true)) {
            $rpr .= '<w:vertAlign w:val="subscript"/>';
        }

        return '<w:r>'.($rpr ? "<w:rPr>{$rpr}</w:rPr>" : '').'<w:t xml:space="preserve">'.htmlspecialchars($text, ENT_XML1 | ENT_QUOTES, 'UTF-8').'</w:t></w:r>';
    }

    /**
     * A shaded box with a title and lines (a one-cell table).
     *
     * @param  list<list<array{0: string, 1: array<int|string, mixed>}>>  $lines
     */
    private function callout(string $title, array $lines): string
    {
        $inner = $this->p([[$title, ['b', 'color' => self::NAVY, 'size' => 24]]], ['after' => 80]);
        foreach ($lines as $runs) {
            $inner .= $this->p($runs, ['after' => 60]);
        }

        return $this->oneCell($inner, self::TINT, self::ROYAL).$this->p([], ['after' => 0]);
    }

    /** @param list<list<array{0: string, 1: array<int|string, mixed>}>> $lines */
    private function box(array $lines): string
    {
        $inner = implode('', array_map(fn ($runs) => $this->p($runs, ['after' => 0]), $lines));

        return $this->oneCell($inner, 'F6F8FC', self::LINE).$this->p([], ['after' => 0]);
    }

    private function oneCell(string $inner, string $fill, string $border): string
    {
        $b = '<w:top w:val="single" w:sz="8" w:color="'.$border.'"/><w:left w:val="single" w:sz="24" w:color="'.$border.'"/><w:bottom w:val="single" w:sz="8" w:color="'.$border.'"/><w:right w:val="single" w:sz="8" w:color="'.$border.'"/>';

        return '<w:tbl><w:tblPr><w:tblW w:w="9626" w:type="dxa"/><w:tblBorders>'.$b.'</w:tblBorders><w:tblCellMar><w:top w:w="140" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tblCellMar></w:tblPr>'
            .'<w:tblGrid><w:gridCol w:w="9626"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9626" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="'.$fill.'"/></w:tcPr>'.$inner.'</w:tc></w:tr></w:tbl>';
    }

    /**
     * A table with a navy header row and light row lines. A row ['__group' => name] is a shaded full-width
     * group row (the course in the catalog).
     *
     * @param  list<string>  $head
     * @param  list<array<int|string, string>>  $rows
     * @param  list<int>  $widths  twips
     * @param  callable(int, string): list<array{0: string, 1: array<int|string, mixed>}>  $cell
     */
    private function table(array $head, array $rows, array $widths, callable $cell): string
    {
        $total = array_sum($widths);
        $line = '<w:top w:val="single" w:sz="4" w:color="'.self::LINE.'"/><w:left w:val="nil"/><w:bottom w:val="single" w:sz="4" w:color="'.self::LINE.'"/><w:right w:val="nil"/><w:insideH w:val="single" w:sz="4" w:color="'.self::LINE.'"/><w:insideV w:val="nil"/>';
        $xml = '<w:tbl><w:tblPr><w:tblW w:w="'.$total.'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'.$line.'</w:tblBorders>'
            .'<w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>';
        foreach ($widths as $w) {
            $xml .= '<w:gridCol w:w="'.$w.'"/>';
        }
        $xml .= '</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>';
        foreach ($head as $i => $h) {
            $xml .= '<w:tc><w:tcPr><w:tcW w:w="'.$widths[$i].'" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="'.self::NAVY.'"/></w:tcPr>'.$this->p([[$h, ['b', 'color' => 'FFFFFF', 'size' => 18]]], ['after' => 0]).'</w:tc>';
        }
        $xml .= '</w:tr>';
        foreach ($rows as $row) {
            $xml .= '<w:tr><w:trPr><w:cantSplit/></w:trPr>';
            if (isset($row['__group'])) {
                $xml .= '<w:tc><w:tcPr><w:tcW w:w="'.$total.'" w:type="dxa"/><w:gridSpan w:val="'.count($widths).'"/><w:shd w:val="clear" w:color="auto" w:fill="'.self::TINT.'"/></w:tcPr>'
                    .$this->p([[$row['__group'], ['b', 'color' => self::ROYAL, 'size' => 21]]], ['after' => 0]).'</w:tc>';
            } else {
                foreach (array_values($row) as $i => $text) {
                    $xml .= '<w:tc><w:tcPr><w:tcW w:w="'.$widths[$i].'" w:type="dxa"/></w:tcPr>'.$this->p($cell($i, (string) $text), ['after' => 0]).'</w:tc>';
                }
            }
            $xml .= '</w:tr>';
        }

        return $xml.'</w:tbl>'.$this->p([], ['after' => 0]);
    }

    /** R = u² sin 2θ / g as a Word equation. */
    private function rangeEquation(): string
    {
        $mr = fn (string $t) => '<m:r><m:t>'.htmlspecialchars($t, ENT_XML1).'</m:t></m:r>';

        return '<m:oMath>'.$mr('R=').'<m:f><m:num><m:sSup><m:e>'.$mr('u').'</m:e><m:sup>'.$mr('2').'</m:sup></m:sSup>'.$mr('sin2θ').'</m:num><m:den>'.$mr('g').'</m:den></m:f></m:oMath>';
    }

    private function drawing(string $rid, int $n, int $widthPx, int $heightPx): string
    {
        $cx = $widthPx * 9525;
        $cy = $heightPx * 9525;

        return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'.$cx.'" cy="'.$cy.'"/><wp:docPr id="'.$n.'" name="Picture '.$n.'"/>'
            .'<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            .'<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'.$n.'" name="image'.$n.'.png"/><pic:cNvPicPr/></pic:nvPicPr>'
            .'<pic:blipFill><a:blip r:embed="'.$rid.'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            .'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'.$cx.'" cy="'.$cy.'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
            .'</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
    }

    /** A small projectile diagram (PNG) for the sample question. */
    private function diagram(): string
    {
        if (! function_exists('imagecreatetruecolor')) {
            // 1×1 white PNG when GD is not installed.
            return (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC');
        }
        $w = 720;
        $h = 400;
        $img = imagecreatetruecolor($w, $h);
        $white = imagecolorallocate($img, 255, 255, 255);
        $ink = imagecolorallocate($img, 30, 42, 68);
        $blue = imagecolorallocate($img, 37, 99, 235);
        $grey = imagecolorallocate($img, 148, 163, 184);
        imagefilledrectangle($img, 0, 0, $w, $h, $white);
        imagesetthickness($img, 3);
        imageline($img, 40, 340, 690, 340, $ink);
        imageline($img, 60, 360, 60, 30, $ink);
        $prev = null;
        for ($x = 0; $x <= 560; $x += 8) {
            $y = (int) round(340 - ($x * (1 - $x / 560)));
            if ($prev) {
                imageline($img, $prev[0], $prev[1], 60 + $x, $y, $blue);
            }
            $prev = [60 + $x, $y];
        }
        imageline($img, 60, 340, 160, 240, $grey);
        imagearc($img, 60, 340, 120, 120, 315, 360, $ink);
        imagestring($img, 5, 130, 305, '45 deg', $ink);
        imagestring($img, 5, 170, 220, 'u = 20 m/s', $ink);
        imagestring($img, 5, 330, 355, 'R = ?', $ink);
        ob_start();
        imagepng($img);
        $png = (string) ob_get_clean();
        imagedestroy($img);

        return $png;
    }

    /** @param array<string, string> $media relationship id → PNG bytes */
    private function package(string $body, array $media, bool $withChrome = true): string
    {
        $ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
            .' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
        $refs = $withChrome ? '<w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/>' : '';
        $document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document '.$ns.'><w:body>'.$body
            .'<w:sectPr>'.$refs.'<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
        $rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
        if ($withChrome) {
            $rels .= '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
                .'<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>';
        }
        $i = 0;
        foreach (array_keys($media) as $id) {
            $i++;
            $rels .= '<Relationship Id="'.$id.'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image'.$i.'.png"/>';
        }
        $rels .= '</Relationships>';
        $heading = fn (string $id, string $name, int $level, int $size) => '<w:style w:type="paragraph" w:styleId="'.$id.'"><w:name w:val="'.$name.'"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>'
            .'<w:pPr><w:keepNext/><w:outlineLvl w:val="'.$level.'"/></w:pPr><w:rPr><w:b/><w:color w:val="'.self::NAVY.'"/><w:sz w:val="'.$size.'"/></w:rPr></w:style>';
        $styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            .'<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Nirmala UI" w:eastAsia="Calibri"/><w:color w:val="1F2433"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-IN"/></w:rPr></w:rPrDefault>'
            .'<w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
            .'<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
            .'<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:color w:val="'.self::NAVY.'"/><w:sz w:val="52"/></w:rPr></w:style>'
            .$heading('Heading1', 'heading 1', 0, 28).'</w:styles>';
        $small = fn (string $runs, string $align) => '<w:p><w:pPr><w:jc w:val="'.$align.'"/></w:pPr>'.$runs.'</w:p>';
        $grey = '<w:rPr><w:color w:val="8A93A6"/><w:sz w:val="16"/></w:rPr>';
        $header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            .$small('<w:r>'.$grey.'<w:t xml:space="preserve">SkillSphere  ·  Question Bank Import Template</w:t></w:r>', 'right').'</w:hdr>';
        $footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            .$small('<w:r>'.$grey.'<w:t xml:space="preserve">Page </w:t></w:r><w:fldSimple w:instr="PAGE"><w:r>'.$grey.'<w:t>1</w:t></w:r></w:fldSimple>'
                .'<w:r>'.$grey.'<w:t xml:space="preserve"> of </w:t></w:r><w:fldSimple w:instr="NUMPAGES"><w:r>'.$grey.'<w:t>1</w:t></w:r></w:fldSimple>', 'center').'</w:ftr>';

        $path = tempnam(sys_get_temp_dir(), 'qtpl');
        $zip = new ZipArchive;
        if ($zip->open($path, ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException('Could not build the Word template.');
        }
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
            .'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            .'<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            .($withChrome ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
                .'<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : '')
            .'<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            .'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
        $zip->addFromString('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
            .'<dc:title>Question Bank Import Template</dc:title><dc:creator>SkillSphere</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">'.now()->toIso8601ZuluString().'</dcterms:created></cp:coreProperties>');
        $zip->addFromString('word/document.xml', $document);
        $zip->addFromString('word/_rels/document.xml.rels', $rels);
        $zip->addFromString('word/styles.xml', $styles);
        if ($withChrome) {
            $zip->addFromString('word/header1.xml', $header);
            $zip->addFromString('word/footer1.xml', $footer);
        }
        $i = 0;
        foreach ($media as $png) {
            $i++;
            $zip->addFromString('word/media/image'.$i.'.png', $png);
        }
        $zip->close();
        $bytes = (string) file_get_contents($path);
        @unlink($path);

        return $bytes;
    }
}
