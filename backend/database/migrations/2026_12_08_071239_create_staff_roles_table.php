<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Team roles: the two built in (reviewer, content manager) and any the super admin adds on
     * Team → Add member. users.role holds the role's key; "access" is what a new member of the role
     * starts with (each member's own access is saved on users.permissions).
     */
    public function up(): void
    {
        Schema::create('staff_roles', function (Blueprint $table) {
            $table->id();
            $table->string('key', 32)->unique();
            $table->string('name', 40)->unique();
            $table->string('description', 200)->nullable();
            $table->json('access');
            $table->boolean('is_system')->default(false);
            $table->timestamps();
        });

        $now = now();
        DB::table('staff_roles')->insert([
            [
                'key' => 'reviewer', 'name' => 'Reviewer', 'is_system' => true, 'created_at' => $now, 'updated_at' => $now,
                'description' => 'Checks the questions sent for review and publishes them, or sends them back with a reason.',
                'access' => json_encode(['review_dashboard' => ['view'], 'review' => ['view', 'update', 'delete']]),
            ],
            [
                'key' => 'content_manager', 'name' => 'Content manager', 'is_system' => true, 'created_at' => $now, 'updated_at' => $now,
                'description' => 'Writes questions and looks after the catalog and notes. Their questions go live only after review.',
                'access' => json_encode([
                    'dashboard' => ['view'], 'catalog' => ['view', 'add', 'update', 'delete'], 'notes' => ['view', 'add', 'update', 'delete'],
                    'content_health' => ['view'], 'questions' => ['view', 'add', 'update', 'delete'], 'import' => ['view', 'add'], 'reports' => ['view', 'update'],
                ]),
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('staff_roles');
    }
};
