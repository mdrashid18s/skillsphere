<?php

use Database\Seeders\PlanSeeder;
use Illuminate\Database\Migrations\Migration;

/**
 * Data only: "Reset to defaults" used to delete and re-create every plan, unlinking students'
 * packages from their plan. Link them again by name within the same class or exam.
 */
return new class extends Migration
{
    public function up(): void
    {
        PlanSeeder::relinkSubscriptions();
    }

    public function down(): void
    {
        // Nothing to undo: the links are correct data.
    }
};
