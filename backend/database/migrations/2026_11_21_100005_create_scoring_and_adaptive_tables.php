<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Per-student skill scores at overall / subject / subtopic granularity.
        Schema::create('skill_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('level', 16); // overall | subject | subtopic
            $table->foreignId('subject_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('subtopic_id')->nullable()->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('score'); // 0..1000 (subtopic level stores mastery 0..100)
            $table->unsignedInteger('questions_attempted')->default(0);
            $table->decimal('weighted_correct', 10, 2)->default(0);
            $table->decimal('weighted_attempted', 10, 2)->default(0);
            $table->timestamps();
            // Index, not unique: NULLs are distinct in PostgreSQL. SkillScoreService uses updateOrCreate.
            $table->index(['user_id', 'level', 'subject_id', 'subtopic_id'], 'skill_scores_scope_idx');
        });

        /*
         * Adaptive difficulty statistics + current mix per scope:
         *   Class/Exam + Subject + Topic + Subtopic.
         * A row with all scope columns NULL and scope_key = 'global' holds engine-wide config.
         */
        Schema::create('difficulty_settings', function (Blueprint $table) {
            $table->id();
            $table->string('scope_key', 191)->unique(); // e.g. exam:3|subject:2|topic:5|subtopic:11
            $table->foreignId('category_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('class_id')->nullable()->constrained('classes')->cascadeOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('subject_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('topic_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('subtopic_id')->nullable()->constrained()->cascadeOnDelete();
            $table->decimal('easy_ratio', 4, 3)->default(0.300);
            $table->decimal('medium_ratio', 4, 3)->default(0.500);
            $table->decimal('hard_ratio', 4, 3)->default(0.200);
            $table->unsignedInteger('sample_size')->default(0);
            $table->unsignedInteger('unique_students')->default(0);
            $table->decimal('correct_rate', 5, 4)->nullable();
            $table->string('last_recommendation', 24)->nullable(); // increase | hold | decrease | insufficient_data
            $table->json('config')->nullable(); // overrides of AdaptiveEngine config for this scope
            $table->timestamp('recalculated_at')->nullable();
            $table->timestamps();
        });

        // Pre-aggregated analytics (daily) for dashboards; written by queued jobs.
        Schema::create('performance_analytics', function (Blueprint $table) {
            $table->id();
            $table->date('date');
            $table->string('dimension', 32); // platform | subject | subtopic | user
            $table->unsignedBigInteger('dimension_id')->nullable();
            $table->unsignedInteger('attempts')->default(0);
            $table->unsignedInteger('questions_answered')->default(0);
            $table->unsignedInteger('questions_correct')->default(0);
            $table->unsignedInteger('unique_students')->default(0);
            $table->decimal('avg_accuracy', 5, 2)->nullable();
            $table->timestamps();
            $table->unique(['date', 'dimension', 'dimension_id']);
        });

        // Key/value platform settings (skill-score weights etc.), cached in Redis.
        Schema::create('platform_settings', function (Blueprint $table) {
            $table->string('key', 96)->primary();
            $table->json('value');
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_settings');
        Schema::dropIfExists('performance_analytics');
        Schema::dropIfExists('difficulty_settings');
        Schema::dropIfExists('skill_scores');
    }
};
