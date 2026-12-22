<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Who an announcement is for:
 *  - audience "all": every student (what every announcement was before this change)
 *  - audience "class" (School): one class (class_id) or, with class_id empty, every school student
 *  - audience "entrance": one entrance exam (entrance_exam_id) or, with it empty, every entrance student
 *
 * Deleting a class / exam deletes its announcements: they would otherwise go out to a wider group.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('announcements', function (Blueprint $table) {
            $table->string('audience', 10)->default('all')->after('priority');
            $table->foreignId('class_id')->nullable()->after('audience')->constrained('classes')->cascadeOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->after('class_id')->constrained('entrance_exams')->cascadeOnDelete();

            $table->index('audience');
        });
    }

    public function down(): void
    {
        Schema::table('announcements', function (Blueprint $table) {
            $table->dropForeign(['class_id']);
            $table->dropForeign(['entrance_exam_id']);
            $table->dropIndex(['audience']);
            $table->dropColumn(['audience', 'class_id', 'entrance_exam_id']);
        });
    }
};
