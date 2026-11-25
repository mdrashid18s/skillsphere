<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            // Exactly one of class_id / entrance_exam_id is set (enforced in QuestionRequest + DB check on PostgreSQL).
            $table->foreignId('class_id')->nullable()->constrained('classes')->nullOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('subject_id')->constrained()->restrictOnDelete();
            $table->foreignId('topic_id')->constrained()->restrictOnDelete();
            $table->foreignId('subtopic_id')->constrained()->restrictOnDelete();
            $table->string('difficulty', 8)->index(); // easy | medium | hard
            $table->text('text');
            $table->text('explanation');
            $table->unsignedTinyInteger('marks')->default(4);
            $table->string('status', 16)->default('draft')->index(); // draft | active | retired
            // Calibrated IRT parameters (nullable until enough data) – used by future strategies.
            $table->decimal('irt_difficulty', 6, 3)->nullable();
            $table->decimal('irt_discrimination', 6, 3)->nullable();
            $table->unsignedInteger('attempts_count')->default(0);
            $table->unsignedInteger('correct_count')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['subtopic_id', 'difficulty', 'status']);
        });

        if (Schema::getConnection()->getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE questions ADD CONSTRAINT questions_scope_xor CHECK ((class_id IS NULL) <> (entrance_exam_id IS NULL))');
            DB::statement("ALTER TABLE questions ADD CONSTRAINT questions_difficulty_chk CHECK (difficulty IN ('easy','medium','hard'))");
        }

        Schema::create('question_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('question_id')->constrained()->cascadeOnDelete();
            $table->char('label', 1); // A | B | C | D
            $table->text('text');
            $table->boolean('is_correct')->default(false);
            $table->unique(['question_id', 'label']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('question_options');
        Schema::dropIfExists('questions');
    }
};
