<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Question types: "Multiple choice – single correct" (every question so far) and "Multiple choice –
 * multiple correct" (two or more of the four options are right). Each question belongs to a type; the
 * type says how many options may be correct and how a multiple-correct answer is marked (set by the
 * super admin on Settings → Question Types).
 *
 * Answers: student_answers.selected_label now holds one or more labels ("A" or "AC", stored labels in
 * order) and its own score; test_results counts partly correct answers separately.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_types', function (Blueprint $table) {
            $table->id();
            $table->string('key', 32)->unique();
            $table->string('name', 60)->unique();
            $table->string('short_name', 30);
            $table->string('description', 300)->nullable();
            $table->unsignedTinyInteger('min_correct');
            $table->unsignedTinyInteger('max_correct');
            // How an answer is marked: standard (right = full marks, wrong = minus), or for multiple
            // correct: partial | all_or_nothing | all_or_nothing_no_negative.
            $table->string('marking_scheme', 32);
            $table->boolean('is_active')->default(true);
            $table->unsignedTinyInteger('sort_order')->default(0);
            $table->timestamps();
        });

        $now = now();
        DB::table('question_types')->insert([
            [
                'key' => 'single_correct', 'name' => 'Multiple choice – single correct', 'short_name' => 'Single correct',
                'description' => 'Four options, exactly one is correct. The student picks one option.',
                'min_correct' => 1, 'max_correct' => 1, 'marking_scheme' => 'standard', 'is_active' => true, 'sort_order' => 1,
                'created_at' => $now, 'updated_at' => $now,
            ],
            [
                'key' => 'multiple_correct', 'name' => 'Multiple choice – multiple correct', 'short_name' => 'Multiple correct',
                'description' => 'Four options, two or more are correct. The student ticks every correct option.',
                'min_correct' => 2, 'max_correct' => 4, 'marking_scheme' => 'partial', 'is_active' => true, 'sort_order' => 2,
                'created_at' => $now, 'updated_at' => $now,
            ],
        ]);
        $single = DB::table('question_types')->where('key', 'single_correct')->value('id');

        Schema::table('questions', function (Blueprint $table) use ($single) {
            $table->foreignId('question_type_id')->default($single)->after('subtopic_id')->constrained('question_types')->restrictOnDelete();
        });

        Schema::table('student_answers', function (Blueprint $table) {
            $table->string('selected_label', 4)->nullable()->change();
            // Marks this answer earned (null until the test is graded); can be partial or negative.
            $table->smallInteger('score')->nullable()->after('is_correct');
        });

        Schema::table('test_results', function (Blueprint $table) {
            $table->unsignedSmallInteger('partial')->default(0)->after('incorrect');
        });
    }

    public function down(): void
    {
        Schema::table('test_results', fn (Blueprint $table) => $table->dropColumn('partial'));
        Schema::table('student_answers', function (Blueprint $table) {
            $table->dropColumn('score');
        });
        DB::table('student_answers')->whereRaw('CHAR_LENGTH(selected_label) > 1')->update(['selected_label' => null]);
        Schema::table('student_answers', fn (Blueprint $table) => $table->char('selected_label', 1)->nullable()->change());
        Schema::table('questions', fn (Blueprint $table) => $table->dropConstrainedForeignId('question_type_id'));
        Schema::dropIfExists('question_types');
    }
};
