<?php

/*
|--------------------------------------------------------------------------
| Previous Year Questions (PYQ) papers
|--------------------------------------------------------------------------
| PYQs are one paper per subject per year (never all subjects mixed). A paper's length follows the
| exam's pattern for that subject; a class subject's paper is as long as the class's test (admin
| Test settings, App\Services\Testing\TestRules).
|
| - years: the years a subject gets papers for when it has none yet (newest first);
| - exams: per entrance-exam slug, the paper of each subject ("default", or by subject name):
|   questions in the paper and minutes for it.
|
| PyqPaperSeeder fills every subject's papers up to these lengths from its question bank.
*/

return [

    'years' => range(2024, 2015),

    'exams' => [
        // 90 questions in 3 hours: 30 per subject, 1 hour each.
        'jee-main' => ['default' => ['questions' => 30, 'minutes' => 60]],
        // Each paper has 18 questions per subject; 3 hours for 3 subjects.
        'jee-adv' => ['default' => ['questions' => 18, 'minutes' => 60]],
        // 180 questions in 180 minutes: Physics 45, Chemistry 45, Biology 90 (Botany + Zoology).
        'neet' => [
            'default' => ['questions' => 45, 'minutes' => 45],
            'Biology' => ['questions' => 90, 'minutes' => 90],
        ],
        // 130 questions in 3 hours.
        'bitsat' => [
            'default' => ['questions' => 40, 'minutes' => 55],
            'Mathematics' => ['questions' => 40, 'minutes' => 55],
            'English Proficiency & Logical Reasoning' => ['questions' => 25, 'minutes' => 35],
        ],
        // A domain subject: 50 questions in 60 minutes.
        'cuet' => ['default' => ['questions' => 50, 'minutes' => 60]],
    ],

];
