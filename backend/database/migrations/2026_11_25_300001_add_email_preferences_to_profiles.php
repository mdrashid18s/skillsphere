<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Email preferences from Settings: a result email after each test and a weekly progress digest. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->boolean('notify_results')->default(true)->after('date_of_birth');
            $table->boolean('notify_weekly')->default(false)->after('notify_results');
            $table->dateTime('last_digest_at')->nullable()->after('notify_weekly');
        });
    }

    public function down(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->dropColumn(['notify_results', 'notify_weekly', 'last_digest_at']);
        });
    }
};
