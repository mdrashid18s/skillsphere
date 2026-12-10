<?php

use App\Models\PlatformSetting;
use App\Services\Scoring\BadgeRules;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Points & badges for every course: every class and every entrance exam earns points, so each student
 * has a badge group on the leaderboard. Other saved badge rules are kept. Afterwards run
 * `php artisan badges:recalculate` to give points for tests taken before.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Nothing to do on an empty database (fresh install, tests): config/badges.php applies there.
        if (! DB::table('classes')->exists() && ! DB::table('entrance_exams')->exists()) {
            return;
        }
        $saved = (array) PlatformSetting::get(BadgeRules::SETTING_KEY, []);
        $saved['enabled'] = true;
        $saved['class_levels'] = DB::table('classes')->pluck('level')->map(fn ($l) => (int) $l)->unique()->sort()->values()->all();
        $saved['exam_ids'] = DB::table('entrance_exams')->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
        PlatformSetting::put(BadgeRules::SETTING_KEY, $saved);
    }

    public function down(): void
    {
        // The earlier choice of classes and exams is not kept; set it again on the admin Points & Badges page.
    }
};
