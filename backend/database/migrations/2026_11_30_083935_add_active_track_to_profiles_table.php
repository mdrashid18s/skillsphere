<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The course the student switched to in My Profile: their class ("class") or their exam ("exam"). */
    public function up(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->string('active_track', 10)->nullable()->after('target_exam');
        });
    }

    public function down(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->dropColumn('active_track');
        });
    }
};
