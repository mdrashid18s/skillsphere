<?php

/*
|--------------------------------------------------------------------------
| Practice levels and the overall (Easy / Medium / Hard) ranking
|--------------------------------------------------------------------------
| A subject's practice test is taken at a level: easy, medium or hard (only questions of that
| difficulty). Medium opens for a subject after scoring more than `unlock_percent` in its easy
| practice test, hard after more than that in its medium one.
|
| The overall rank of a course (class or exam) has one leaderboard per level. A student is ranked
| at a level once they have a practice test at that level in every required subject (every active
| subject of the course); their best test per subject counts.
*/

return [

    'levels' => ['easy', 'medium', 'hard'],

    'unlock_percent' => 75,

    // Students listed per leaderboard (the student's own rank is always returned).
    'max_rows' => 200,

    // How long a computed leaderboard is reused. Any new test result makes a fresh one at once.
    'cache_minutes' => 30,

];
