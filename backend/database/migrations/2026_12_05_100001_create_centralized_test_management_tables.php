<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Centralized Admin-Controlled Test Management & Student Access:
 *  - Extends `tests` with Admin management metadata (draft/published status, free/paid access, attempt limit, availability dates, multi-subject/topic tracking)
 *  - `test_questions` holds curated ordered questions from the Question Bank so every student receives the exact same test
 *  - `plan_tests` links Paid Tests to specific Subscription Plans
 *  - `test_attempts` snapshots key test rules (`test_level`, `test_snapshot`) so historical attempts never drift when Admin later modifies unpublished tests
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->boolean('is_admin_managed')->default(false)->after('id')->index();
            $table->text('description')->nullable()->after('title');
            $table->string('status', 20)->default('published')->after('description')->index();
            $table->string('access_type', 16)->default('free')->after('status')->index();
            $table->unsignedSmallInteger('max_attempts')->nullable()->default(1)->after('access_type');
            $table->json('subject_ids')->nullable()->after('scope');
            $table->json('topic_ids')->nullable()->after('subject_ids');
            $table->timestamp('available_from')->nullable()->after('negative_marks');
            $table->timestamp('available_until')->nullable()->after('available_from');
            $table->timestamp('published_at')->nullable()->after('available_until');
            $table->foreignId('created_by')->nullable()->after('published_at')->constrained('users')->nullOnDelete();
        });

        Schema::create('test_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('test_id')->constrained('tests')->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('questions')->restrictOnDelete();
            $table->unsignedSmallInteger('position');
            $table->unsignedSmallInteger('marks')->nullable();
            $table->timestamps();

            $table->unique(['test_id', 'question_id']);
            $table->unique(['test_id', 'position']);
        });

        Schema::create('plan_tests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->cascadeOnDelete();
            $table->foreignId('test_id')->constrained('tests')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['plan_id', 'test_id']);
        });

        Schema::table('test_attempts', function (Blueprint $table) {
            $table->string('test_level', 16)->nullable()->after('engine_strategy');
            $table->json('test_snapshot')->nullable()->after('test_level');
        });
    }

    public function down(): void
    {
        Schema::table('test_attempts', function (Blueprint $table) {
            $table->dropColumn(['test_level', 'test_snapshot']);
        });

        Schema::dropIfExists('plan_tests');
        Schema::dropIfExists('test_questions');

        Schema::table('tests', function (Blueprint $table) {
            $table->dropConstrainedForeignId('created_by');
            $table->dropColumn([
                'is_admin_managed',
                'description',
                'status',
                'access_type',
                'max_attempts',
                'subject_ids',
                'topic_ids',
                'available_from',
                'available_until',
                'published_at',
            ]);
        });
    }
};
