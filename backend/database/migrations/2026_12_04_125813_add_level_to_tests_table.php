<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A practice test is taken at a level — easy, medium or hard (only questions of that difficulty).
 * Medium and hard open per subject after more than 75% at the level below (config/ranking.php).
 * Older practice tests and every other test type have no level.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->string('level', 10)->nullable()->after('mode');
            $table->index(['mode', 'level', 'subject_id']);
        });
    }

    public function down(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->dropIndex(['mode', 'level', 'subject_id']);
            $table->dropColumn('level');
        });
    }
};
