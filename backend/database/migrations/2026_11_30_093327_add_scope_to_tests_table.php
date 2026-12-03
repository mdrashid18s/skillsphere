<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A practice test covers the subtopics the student picked (scope: their ids) and a topic test can
     * cover a whole topic; scope_key tells such tests apart when the same test row is looked up again.
     */
    public function up(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->json('scope')->nullable()->after('paper_set');
            $table->string('scope_key', 64)->nullable()->after('scope')->index();
        });
    }

    public function down(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->dropIndex(['scope_key']);
            $table->dropColumn(['scope', 'scope_key']);
        });
    }
};
