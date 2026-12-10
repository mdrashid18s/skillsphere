<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->timestamp('flagged_reviewed_at')->nullable()->after('submit_reason');
            $table->index('flagged_reviewed_at');
        });
    }

    public function down(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->dropIndex(['flagged_reviewed_at']);
            $table->dropColumn('flagged_reviewed_at');
        });
    }
};
