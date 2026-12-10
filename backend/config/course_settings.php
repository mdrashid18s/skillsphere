<?php

/**
 * SkillsSphere Central Course & Test Configuration Defaults.
 *
 * All values defined here serve as the baseline defaults.
 * Super Admins can override any of these settings dynamically via the
 * Admin Panel (saved into `platform_settings` and `plans` database tables).
 */

return [
    /*
    |--------------------------------------------------------------------------
    | Global Free Test Allowance
    |--------------------------------------------------------------------------
    | Number of free mock tests unlocked for every newly registered student
    | on their initial track (class or entrance).
    */
    'free_test_limit' => (int) env('DEFAULT_FREE_TESTS', 5),

    /*
    |--------------------------------------------------------------------------
    | Default Test Execution Rules
    |--------------------------------------------------------------------------
    | Universal test parameters used when generating new adaptive test sessions.
    */
    'test_rules' => [
        'total_questions' => (int) env('TEST_TOTAL_QUESTIONS', 50),
        'duration_minutes' => (int) env('TEST_DURATION_MINUTES', 60),
        'marks_per_question' => (int) env('TEST_MARKS_PER_QUESTION', 4),
        'negative_marks' => (int) env('TEST_NEGATIVE_MARKS', 1),
        'mock_questions' => (int) env('TEST_MOCK_QUESTIONS', 90),
        'mock_minutes' => (int) env('TEST_MOCK_MINUTES', 120),
    ],

    /*
    |--------------------------------------------------------------------------
    | Entrance Exam Course Plans
    |--------------------------------------------------------------------------
    | Default pricing, test counts, validity, and feature sets for competitive exams.
    */
    'entrance_plans' => [
        'neet' => [
            'name' => 'NEET',
            'description' => 'Complete NEET UG test package with practice tests, notes & all subjects',
            'price' => 1499,
            'test_count' => 120,
            'duration_days' => null, // null = lasts until all tests are consumed
            'features' => [
                'Topic tests & practice tests',
                'Step-by-step solutions',
                'Overall percentage & topic mastery',
                'All-India rank benchmark',
            ],
        ],
        'jee-main' => [
            'name' => 'JEE Main',
            'description' => 'JEE Main test series with practice tests, PCM notes & chapter tests',
            'price' => 1499,
            'test_count' => 120,
            'duration_days' => null,
            'features' => [
                'Topic tests & practice tests',
                'Step-by-step solutions',
                'Overall percentage & topic mastery',
                'Speed & accuracy analysis',
            ],
        ],
        'jee-adv' => [
            'name' => 'JEE Advanced',
            'description' => 'Advanced high-difficulty paper series with multi-correct and numerical questions',
            'price' => 1999,
            'test_count' => 150,
            'duration_days' => null,
            'features' => [
                'Topic tests & practice tests',
                'Multi-correct & numericals',
                'In-depth question analysis',
                'Overall percentage & topic mastery',
            ],
        ],

        'bitsat' => [
            'name' => 'BITSAT',
            'description' => 'BITSAT speed & accuracy test package with practice tests and notes',
            'price' => 999,
            'test_count' => 100,
            'duration_days' => null,
            'features' => [
                'Topic tests & practice tests',
                'Speed & accuracy mocks',
                'Detailed test solutions',
                'Negative marking practice',
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | School Class Course Plans (Class 1 to 12)
    |--------------------------------------------------------------------------
    | Default pricing tiers and feature offerings across school stages.
    */
    'class_tiers' => [
        'primary' => [
            'levels' => [1, 2, 3, 4, 5],
            'price' => 299,
            'test_count' => 30,
            'duration_days' => null,
            'features' => [
                'Practice tests & concept practice',
                'Step-by-step hints & solutions',
                'Topic mastery progress badges',
                'Chapter diagnostic tests',
            ],
        ],
        'middle' => [
            'levels' => [6, 7, 8],
            'price' => 499,
            'test_count' => 50,
            'duration_days' => null,
            'features' => [
                'Topic tests & practice tests',
                'CBSE, ICSE & State syllabus',
                'Detailed step-by-step solutions',
                'Accuracy & score tracking',
            ],
        ],
        'secondary' => [
            'levels' => [9, 10],
            'price' => 699,
            'test_count' => 75,
            'duration_days' => null,
            'features' => [
                'Topic tests & practice tests',
                'All core subjects covered',
                'Detailed solutions & gap analysis',
                'Target score & weak area insights',
            ],
        ],
        'senior' => [
            'levels' => [11, 12],
            'price' => 999,
            'test_count' => 100,
            'duration_days' => null,
            'features' => [
                'Practice tests & full syllabus',
                'Science & Commerce full syllabus',
                'Conceptual application tests',
                'Step-by-step detailed solutions',
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Standard Course Package Tiers (Basic, Intermediate, Advance)
    |--------------------------------------------------------------------------
    | Every class and entrance exam offers exactly these 3 transparent tiers:
    |  - Basic: ₹99 (30 tests, no PYQ)
    |  - Intermediate: ₹149 (75 tests + practice tests + PYQs)
    |  - Advance: ₹249 (150 tests + full PYQ bank + Advanced Adaptive)
    */
    'course_tiers' => [
        'basic' => [
            'tier_name' => 'Basic',
            'price' => 99,
            'test_count' => 30,
            'includes_pyq' => false,
            'features' => [
                '30 Practice tests for your syllabus',
                'Chapter & topic-wise tests',
                'Step-by-step detailed solutions',
                'Overall percentage & topic mastery progress',
            ],
        ],
        'intermediate' => [
            'tier_name' => 'Intermediate',
            'price' => 149,
            'test_count' => 75,
            'includes_pyq' => true,
            'features' => [
                '75 Practice tests for your syllabus',
                'Previous Year Questions (PYQ) included',
                'Practice tests from any topics you pick',
                'Step-by-step detailed solutions',
                'Target score & weak area insights',
            ],
        ],
        'advance' => [
            'tier_name' => 'Advance',
            'price' => 249,
            'test_count' => 150,
            'includes_pyq' => true,
            'features' => [
                '150 Practice tests for your syllabus',
                'Full Previous Year Questions (PYQ) bank & year-wise tests',
                'High-difficulty adaptive challenge papers',
                'Practice tests across all core subjects',
                'Priority detailed solutions & performance gap analysis',
            ],
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Available Feature Presets for Easy Selection
    |--------------------------------------------------------------------------
    /*
     | Tag suggestions that Super Admins can click to attach to any course plan.
     */
    'feature_presets' => [
        'Adaptive analysis (50–60 min)',
        'Chapter-wise notes',
        'Detailed solutions & result analysis',
        'Overall percentage & topic mastery',
        'Topic tests for every topic',
        'Previous Year Questions (PYQ) included',
        'Full Previous Year Questions (PYQ) bank & year-wise tests',
        'Practice tests from any topics you pick',
        'Exam pattern negative marking',
        'Step-by-step hints & formulas',
        'All subjects included',
        'Instant performance breakdown',
        'Weak area detection & practice',
        'Leaderboard for your class or exam',
    ],
];
