<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->boolean('notify_streak')->default(true)->after('notify_weekly');
            $table->timestamp('last_streak_reminder_at')->nullable()->after('last_digest_at');
        });
    }

    public function down(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->dropColumn(['notify_streak', 'last_streak_reminder_at']);
        });
    }
};
