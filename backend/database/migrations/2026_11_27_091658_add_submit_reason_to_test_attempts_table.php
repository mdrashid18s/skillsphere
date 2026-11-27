<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Why an attempt was auto-submitted: time_up | left_window (null = the student submitted). */
    public function up(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->string('submit_reason', 20)->nullable()->after('submitted_at');
        });
    }

    public function down(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->dropColumn('submit_reason');
        });
    }
};
