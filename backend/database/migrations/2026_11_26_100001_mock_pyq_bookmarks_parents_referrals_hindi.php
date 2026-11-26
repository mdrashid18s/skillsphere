<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Review features:
 *  - tests.mode: topic (default) | mock (full-subject paper) | pyq (previous-year questions), pyq_year
 *  - question_bookmarks: questions a student saved to revise
 *  - profiles: parent name / email, weekly parent report, private share link
 *  - users: referral code, who referred them, bonus free tests earned
 *  - Hindi-medium text for questions, options and explanations
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->string('mode', 8)->default('topic')->after('subtopic_id')->index();
            $table->unsignedSmallInteger('pyq_year')->nullable()->after('mode');
        });

        Schema::create('question_bookmarks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('question_id')->constrained()->cascadeOnDelete();
            $table->string('note', 500)->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'question_id']);
        });

        Schema::table('profiles', function (Blueprint $table) {
            $table->string('parent_name', 120)->nullable();
            $table->string('parent_email')->nullable();
            $table->boolean('parent_weekly_report')->default(false);
            $table->string('parent_report_token', 64)->nullable()->unique();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->string('referral_code', 16)->nullable()->unique();
            $table->foreignId('referred_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('referral_rewarded_at')->nullable();
            $table->unsignedSmallInteger('bonus_free_tests')->default(0);
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->text('text_hi')->nullable()->after('text');
            $table->text('explanation_hi')->nullable()->after('explanation');
        });
        Schema::table('question_options', function (Blueprint $table) {
            $table->text('text_hi')->nullable()->after('text');
        });
    }

    public function down(): void
    {
        Schema::table('question_options', fn (Blueprint $t) => $t->dropColumn('text_hi'));
        Schema::table('questions', fn (Blueprint $t) => $t->dropColumn(['text_hi', 'explanation_hi']));
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('referred_by');
            $table->dropUnique(['referral_code']);
            $table->dropColumn(['referral_code', 'referral_rewarded_at', 'bonus_free_tests']);
        });
        Schema::table('profiles', function (Blueprint $table) {
            $table->dropUnique(['parent_report_token']);
            $table->dropColumn(['parent_name', 'parent_email', 'parent_weekly_report', 'parent_report_token']);
        });
        Schema::dropIfExists('question_bookmarks');
        Schema::table('tests', function (Blueprint $table) {
            $table->dropIndex(['mode']);
            $table->dropColumn(['mode', 'pyq_year']);
        });
    }
};
