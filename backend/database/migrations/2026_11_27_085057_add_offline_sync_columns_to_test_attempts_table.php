<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * last_seen_at: the student's last contact before the deadline (offline at the end → answers kept on the device can still sync).
     * late_answers: answers that reached the server after the deadline (chosen in time, while offline).
     */
    public function up(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->timestamp('last_seen_at')->nullable()->after('expires_at');
            $table->unsignedSmallInteger('late_answers')->default(0)->after('last_seen_at');
        });
    }

    public function down(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->dropColumn(['last_seen_at', 'late_answers']);
        });
    }
};
