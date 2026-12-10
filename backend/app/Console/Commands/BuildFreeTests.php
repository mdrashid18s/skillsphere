<?php

namespace App\Console\Commands;

use App\Services\Testing\FreeTestBuilder;
use Illuminate\Console\Command;

/**
 * Free tests for everyone: makes the missing 5 subject-wise free tests of every active class and entrance
 * exam (one per main subject, 60% hard, 25% medium, 15% easy; a course with fewer than 5 subjects gets hard
 * tests of its main subject) and retires the old mixed ones. Safe to run again, e.g. after adding a class or exam.
 */
class BuildFreeTests extends Command
{
    protected $signature = 'tests:build-free';

    protected $description = 'Make the 5 subject-wise free tests of every active class and entrance exam';

    public function handle(FreeTestBuilder $builder): int
    {
        $result = $builder->buildAll();
        $this->info("Made {$result['created']} free tests for {$result['courses']} courses; retired {$result['retired']} old free tests.");

        return self::SUCCESS;
    }
}
