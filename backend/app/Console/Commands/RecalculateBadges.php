<?php

namespace App\Console\Commands;

use App\Services\Scoring\BadgeService;
use Illuminate\Console\Command;

/**
 * Points & badges for everyone: awards past tests that earn points under the current rules (no
 * celebration for those), then rebuilds every total and badge. The same as "Recalculate" on the
 * admin Points & Badges page. Run it once after setting up, and again after changing the rules.
 */
class RecalculateBadges extends Command
{
    protected $signature = 'badges:recalculate';

    protected $description = 'Award past tests and recalculate every student\'s points and badge with the current rules';

    public function handle(BadgeService $badges): int
    {
        $done = $badges->recalculateEveryone();
        $this->info("Checked {$done['students']} students; {$done['awarded']} past tests awarded points.");

        return self::SUCCESS;
    }
}
