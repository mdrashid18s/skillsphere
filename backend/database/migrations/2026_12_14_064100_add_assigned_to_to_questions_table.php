<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The reviewer a question waiting for review is with: each waiting question goes to one reviewer only
 * (App\Services\Testing\ReviewAssigner). Questions already waiting are shared out the first time the
 * review desk is opened, so nothing is filled in here.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->foreignId('assigned_to')->nullable()->after('submitted_at')->constrained('users')->nullOnDelete();
            $table->index(['status', 'assigned_to']);
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex(['status', 'assigned_to']);
            $table->dropConstrainedForeignId('assigned_to');
        });
    }
};
