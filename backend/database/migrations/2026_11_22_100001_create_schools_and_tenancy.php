<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Multi-school (tenancy):
 *  - schools: each school gets a URL code, e.g. localhost:3000/ero
 *  - users.school_id: NULL for platform users (super_admin, content_manager)
 *  - questions.school_id: NULL = shared bank (super admin), set = school-only extra questions
 * Existing platform admins (role "admin", no school) become "super_admin".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('schools', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique(); // URL segment: lowercase letters, digits, hyphens
            $table->string('name');
            $table->string('city', 120)->nullable();
            $table->string('contact_email')->nullable();
            $table->string('logo_url')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('school_id')->nullable()->after('id')->constrained()->restrictOnDelete();
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->foreignId('school_id')->nullable()->after('id')->constrained()->restrictOnDelete();
        });

        DB::table('users')->where('role', 'admin')->whereNull('school_id')->update(['role' => 'super_admin']);
    }

    public function down(): void
    {
        DB::table('users')->where('role', 'super_admin')->update(['role' => 'admin']);

        Schema::table('questions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('school_id');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('school_id');
        });
        Schema::dropIfExists('schools');
    }
};
