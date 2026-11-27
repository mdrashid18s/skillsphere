<?php

/*
| Test, scoring and adaptive-engine defaults. Admin overrides live in
| platform_settings / difficulty_settings and take precedence at runtime.
*/

return [
    'total_questions' => (int) env('TEST_TOTAL_QUESTIONS', 50),
    'duration_minutes' => (int) env('TEST_DURATION_MINUTES', 60),
    'marks_per_question' => 4,
    'negative_marks' => 1,

    // Answers arriving this many seconds after expires_at are still accepted (network latency).
    // Full mock test: a whole-subject paper (questions spread over every topic).
    'mock_questions' => (int) env('TEST_MOCK_QUESTIONS', 90),
    'mock_minutes' => (int) env('TEST_MOCK_MINUTES', 120),
    // Exam-pattern and practice papers can be shorter when fewer questions exist, but never below this.
    'paper_min_questions' => (int) env('TEST_PAPER_MIN_QUESTIONS', 2),
    // Screen lock: tests run in full screen with the tab check, and leaving the screen gives this many
    // warnings before it submits the test (0 = submits at once). The super admin can change both, per course too.
    'screen_lock' => (bool) env('TEST_SCREEN_LOCK', true),
    'max_warnings' => (int) env('TEST_MAX_WARNINGS', 3),
    // Free tests a student and their friend each get when the friend signs up with their code.
    'referral_bonus_tests' => (int) env('REFERRAL_BONUS_TESTS', 2),
    'referral_max_rewards' => (int) env('REFERRAL_MAX_REWARDS', 10),

    'grace_seconds' => (int) env('TEST_GRACE_SECONDS', 5),
    // A device that went offline before the end can still sync answers it recorded in time
    // for this many minutes after the deadline; the attempt is auto-submitted after that.
    'offline_window_minutes' => (int) env('TEST_OFFLINE_WINDOW_MINUTES', 15),

    'otp' => [
        'length' => 6,
        'ttl_minutes' => 10,
        'max_attempts' => 5,
        'resend_cooldown_seconds' => 30,
        // Until real email (SMTP) is set up, the code is returned to the app and shown on the
        // verification screen. Defaults to on while MAIL_MAILER is "log"; set OTP_SHOW_ON_SCREEN=false once SMTP works.
        'show_on_screen' => (bool) env('OTP_SHOW_ON_SCREEN', in_array(env('MAIL_MAILER', 'log'), ['log', 'array'], true)),
    ],

    'adaptive' => [
        'strategy' => env('ADAPTIVE_STRATEGY', 'threshold'), // threshold | irt_1pl | irt_2pl
        'base_mix' => ['easy' => 0.30, 'medium' => 0.50, 'hard' => 0.20],
        'min_bucket' => 0.10,
        'min_sample_size' => 200,
        'min_unique_students' => 20,
        'increase_threshold' => 0.75,
        'decrease_threshold' => 0.45,
        'max_step' => 0.10,
        'window_days' => 30,
        'personal_weight' => 0.30,
        'personal_min_answers' => 20,
        // Minimum hours between two mix changes for the same scope.
        'min_recalc_interval_hours' => 6,
    ],

    'skill' => [
        'weights' => ['accuracy' => 0.30, 'difficulty' => 0.45, 'consistency' => 0.15, 'speed' => 0.10],
        'difficulty_weight' => ['easy' => 1.0, 'medium' => 1.5, 'hard' => 2.2],
        'target_seconds_per_question' => 72,
        'ema_alpha' => 0.30,
        'mastery_prior_weight' => 5,
    ],
];
