<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Every account starts at Bronze 1 (0–99 points): new ones by default, existing ones now. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('badge_tier', 32)->default('bronze')->nullable()->change();
            $table->unsignedTinyInteger('badge_level')->default(1)->nullable()->change();
        });
        DB::table('users')->whereNull('badge_tier')->update(['badge_tier' => 'bronze', 'badge_level' => 1]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('badge_tier', 32)->default(null)->nullable()->change();
            $table->unsignedTinyInteger('badge_level')->default(null)->nullable()->change();
        });
    }
};
