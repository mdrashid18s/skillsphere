<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Rich text written in the full-page question editor. The plain `text` columns stay as they are:
 * they are filled from the HTML and used for search, CSV, PDF and older screens.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->mediumText('text_html')->nullable()->after('text');
            $table->mediumText('explanation_html')->nullable()->after('explanation');
        });
        Schema::table('question_options', function (Blueprint $table) {
            $table->text('text_html')->nullable()->after('text');
        });
    }

    public function down(): void
    {
        Schema::table('question_options', function (Blueprint $table) {
            $table->dropColumn('text_html');
        });
        Schema::table('questions', function (Blueprint $table) {
            $table->dropColumn(['text_html', 'explanation_html']);
        });
    }
};
