<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The formatted message (App\Services\Email\RichText, as JSON). `content` keeps the same words as plain
        // text, for search and the short previews in lists. Older announcements have only `content`.
        Schema::table('announcements', function (Blueprint $table) {
            $table->json('body')->nullable()->after('content');
        });
    }

    public function down(): void
    {
        Schema::table('announcements', function (Blueprint $table) {
            $table->dropColumn('body');
        });
    }
};
