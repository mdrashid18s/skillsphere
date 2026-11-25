<?php

use Database\Seeders\PlanSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Plans are bought per exam or per class (not per month):
 *  - a plan unlocks unlimited tests for one entrance exam (e.g. NEET) or one class (e.g. Class 8);
 *  - free tests are counted separately for class tests and entrance tests.
 * The old time-only plans are replaced by one plan per exam and per class.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->string('category', 20)->default('entrance')->after('id'); // class | entrance
            $table->foreignId('class_id')->nullable()->after('category')->constrained('classes')->cascadeOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->after('class_id')->constrained('entrance_exams')->cascadeOnDelete();
        });
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->foreignId('class_id')->nullable()->after('plan_id')->constrained('classes')->nullOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->after('class_id')->constrained('entrance_exams')->nullOnDelete();
        });

        DB::table('subscriptions')->whereIn('plan_id', DB::table('plans')->pluck('id'))->update(['plan_id' => null]);
        DB::table('plans')->delete();

        (new PlanSeeder)->run();
    }

    public function down(): void
    {
        Schema::table('subscriptions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('entrance_exam_id');
            $table->dropConstrainedForeignId('class_id');
        });
        Schema::table('plans', function (Blueprint $table) {
            $table->dropConstrainedForeignId('entrance_exam_id');
            $table->dropConstrainedForeignId('class_id');
            $table->dropColumn('category');
        });
    }
};
