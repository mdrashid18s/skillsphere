<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The parent's WhatsApp number (10 digits). The admin sends the progress report PDF to it; students
 * with the same parent number are treated as siblings.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->string('parent_mobile', 10)->nullable()->after('parent_email');
            $table->index('parent_mobile');
        });
    }

    public function down(): void
    {
        Schema::table('profiles', function (Blueprint $table) {
            $table->dropIndex(['parent_mobile']);
            $table->dropColumn('parent_mobile');
        });
    }
};
