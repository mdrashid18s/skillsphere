<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A "test" is the configuration a student chose (scope + rules). Many attempts can share one.
        Schema::create('tests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            $table->foreignId('class_id')->nullable()->constrained('classes')->nullOnDelete();
            $table->foreignId('board_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('subject_id')->constrained()->restrictOnDelete();
            $table->foreignId('topic_id')->constrained()->restrictOnDelete();
            $table->foreignId('subtopic_id')->constrained()->restrictOnDelete();
            $table->string('title');
            $table->unsignedSmallInteger('total_questions')->default(50);
            $table->unsignedSmallInteger('duration_minutes')->default(60);
            $table->unsignedTinyInteger('marks_per_question')->default(4);
            $table->unsignedTinyInteger('negative_marks')->default(1);
            $table->timestamps();
            // Not unique: NULL scope columns are distinct in PostgreSQL. TestGenerationService uses firstOrCreate.
            $table->index(['category_id', 'class_id', 'entrance_exam_id', 'subtopic_id'], 'tests_scope_idx');
        });

        Schema::create('test_attempts', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique(); // exposed in URLs instead of the numeric id
            $table->foreignId('test_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('status', 16)->default('in_progress')->index(); // in_progress | submitted | auto_submitted
            // Authoritative server timestamps – the browser timer is display only.
            $table->dateTime('started_at');
            $table->dateTime('expires_at')->index();
            $table->timestamp('submitted_at')->nullable();
            // Snapshot of the difficulty mix the engine used, for auditability.
            $table->json('difficulty_mix');
            $table->string('engine_strategy', 32);
            $table->timestamps();
            $table->index(['user_id', 'status']);
        });

        // One row per question in the paper (position = question number). Holds the student's answer.
        Schema::create('student_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('test_attempt_id')->constrained()->cascadeOnDelete();
            $table->foreignId('question_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('position');
            // Per-attempt option order, e.g. ["C","A","D","B"] → displayed A..D map to stored labels.
            $table->json('option_order');
            $table->char('selected_label', 1)->nullable(); // stored (canonical) label
            $table->boolean('marked_for_review')->default(false);
            $table->boolean('visited')->default(false);
            $table->unsignedInteger('time_spent')->default(0);
            $table->boolean('is_correct')->nullable(); // filled at grading
            $table->timestamp('answered_at')->nullable();
            $table->timestamps();
            $table->unique(['test_attempt_id', 'question_id']);
            $table->unique(['test_attempt_id', 'position']);
        });

        Schema::create('test_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('test_attempt_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->integer('score');
            $table->unsignedSmallInteger('max_score');
            $table->unsignedSmallInteger('correct');
            $table->unsignedSmallInteger('incorrect');
            $table->unsignedSmallInteger('unattempted');
            $table->decimal('accuracy', 5, 2);
            $table->unsignedInteger('time_taken_seconds');
            $table->unsignedSmallInteger('test_skill_score'); // 0..1000 for this test
            $table->unsignedSmallInteger('overall_skill_score'); // student's overall after this test
            $table->smallInteger('skill_score_delta')->nullable();
            $table->json('components'); // accuracy, difficulty, speed, consistency
            $table->json('topic_performance');
            $table->json('difficulty_performance');
            $table->json('progression');
            $table->json('strengths');
            $table->json('improvements');
            $table->timestamps();
            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('test_results');
        Schema::dropIfExists('student_answers');
        Schema::dropIfExists('test_attempts');
        Schema::dropIfExists('tests');
    }
};
