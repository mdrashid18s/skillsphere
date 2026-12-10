<?php

/*
|--------------------------------------------------------------------------
| Student points & badges (every class; entrance exams chosen by the admin)
|--------------------------------------------------------------------------
| These are the defaults: the admin panel (Points & Badges) changes them at any time
| (App\Services\Scoring\BadgeRules). New tests use the rules at once; "Recalculate" there (or
| `php artisan badges:recalculate`) applies them to past tests too.
|
| - enabled: the whole points & badges system on or off;
| - class_levels: which classes earn points; exam_ids: which entrance exams do (none by default);
| - free_tests: whether free tests (taken without a plan) earn points;
| - all_plans / plan_ids: tests taken with any plan earn points, or only with the listed plans;
| - points: points for a test's final percentage (whole number, rounded half up), checked top to bottom;
| - tiers: badge tiers in order. A tier with `levels` > 1 has numbered sub-levels of `step` points each
|   ("Bronze 1" … "Bronze 5"); a tier with one level is a single badge ("Master"). Each tier starts
|   where the one before ends (its `from` + levels × step).
|   `image` is the picture in frontend/public; `color` the tier's colour on the page.
*/

return [

    'enabled' => true,

    // Every class earns points (the leaderboard ranks students within their badge); exams are chosen on
    // the admin page (a migration turned every existing exam on).
    'class_levels' => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],

    'exam_ids' => [],

    'free_tests' => true,

    'all_plans' => true,

    'plan_ids' => [],

    'points' => [
        ['min' => 90, 'max' => 100, 'points' => 15],
        ['min' => 86, 'max' => 89, 'points' => 10],
        ['min' => 80, 'max' => 85, 'points' => 5],
        ['min' => 75, 'max' => 79, 'points' => 2],
        ['min' => 71, 'max' => 74, 'points' => 1],
        ['min' => 0, 'max' => 70, 'points' => 0],
    ],

    'tiers' => [
        ['key' => 'bronze', 'name' => 'Bronze', 'from' => 0, 'levels' => 5, 'step' => 100, 'image' => '/badges/bronze.png', 'color' => '#B45309'],
        ['key' => 'silver', 'name' => 'Silver', 'from' => 500, 'levels' => 5, 'step' => 100, 'image' => '/badges/silver.png', 'color' => '#475569'],
        ['key' => 'gold', 'name' => 'Gold', 'from' => 1000, 'levels' => 5, 'step' => 100, 'image' => '/badges/gold.png', 'color' => '#CA8A04'],
        ['key' => 'diamond', 'name' => 'Diamond', 'from' => 1500, 'levels' => 5, 'step' => 100, 'image' => '/badges/diamond.png', 'color' => '#0284C7'],
        ['key' => 'master', 'name' => 'Master', 'from' => 2000, 'levels' => 1, 'step' => 500, 'image' => '/badges/master.png', 'color' => '#7E22CE'],
        ['key' => 'grand_master', 'name' => 'Grand Master', 'from' => 2500, 'levels' => 1, 'step' => null, 'image' => '/badges/grand-master.png', 'color' => '#1E3A8A'],
    ],

];
